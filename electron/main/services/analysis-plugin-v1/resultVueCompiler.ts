import { createHash } from 'node:crypto';

import { parse as parseJavaScript } from '@babel/parser';
import {
    compileScript,
    compileStyle,
    compileTemplate,
    parse,
    type SFCDescriptor,
} from '@vue/compiler-sfc';
import MagicString from 'magic-string';

import {
    getAnalysisResultRuntimeGlobalName,
    orderAnalysisResultRuntimeDependencies,
} from '../../../common/analysisResultRuntimeDependencies';

export interface CompiledAnalysisResultVue {
    format: 'analysis-result-vue/iife-v1';
    sourceHash: string;
    codeHash: string;
    code: string;
    css: string;
    dependencies: string[];
}

function assertNoDynamicCode(node: any): void {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'ImportExpression' || (node.type === 'CallExpression' && node.callee?.type === 'Import')) {
        throw new Error('result.vue dynamic import is not allowed');
    }
    if (node.type === 'CallExpression' && node.callee?.type === 'Identifier' && node.callee.name === 'require') {
        throw new Error('result.vue require() is not allowed');
    }
    for (const [key, value] of Object.entries(node)) {
        if (['loc', 'start', 'end', 'extra'].includes(key)) continue;
        if (Array.isArray(value)) value.forEach(assertNoDynamicCode);
        else if (value && typeof value === 'object') assertNoDynamicCode(value);
    }
}

function transformModuleToIife(moduleCode: string): { code: string; dependencies: string[] } {
    const ast = parseJavaScript(moduleCode, { sourceType: 'module', plugins: ['typescript'] });
    assertNoDynamicCode(ast.program);
    const output = new MagicString(moduleCode);
    const dependencies = new Set<string>();

    for (const statement of ast.program.body as any[]) {
        if (statement.type === 'ImportDeclaration') {
            const source = String(statement.source.value);
            const globalName = getAnalysisResultRuntimeGlobalName(source);
            if (!globalName) throw new Error(`result.vue import is not allowed: ${source}`);
            if (statement.specifiers.length === 0) throw new Error(`result.vue side-effect import is not allowed: ${source}`);
            dependencies.add(source);
            const declarations = statement.specifiers.map((specifier: any) => {
                if (specifier.type === 'ImportNamespaceSpecifier' || specifier.type === 'ImportDefaultSpecifier') {
                    return `const ${specifier.local.name} = globalThis[${JSON.stringify(globalName)}]`;
                }
                const importedName = specifier.imported.name ?? specifier.imported.value;
                return `const ${specifier.local.name} = globalThis[${JSON.stringify(globalName)}][${JSON.stringify(importedName)}]`;
            });
            output.overwrite(statement.start, statement.end, `${declarations.join(';\n')};`);
            continue;
        }
        if (statement.type === 'ExportNamedDeclaration') {
            const declaration = statement.declaration;
            if (!declaration || declaration.type !== 'FunctionDeclaration' || declaration.id?.name !== 'render') {
                throw new Error('result.vue named exports are not allowed');
            }
            output.remove(statement.start, declaration.start);
            continue;
        }
        if (statement.type === 'ExportDefaultDeclaration') {
            if (statement.declaration?.type !== 'Identifier' || statement.declaration.name !== '__sfc__') {
                throw new Error('result.vue default export must be the compiled component');
            }
            output.overwrite(statement.start, statement.end, 'globalThis.AnalysisPluginResultComponent = __sfc__;');
            continue;
        }
        if (statement.type === 'ExportAllDeclaration') throw new Error('result.vue re-exports are not allowed');
    }
    return { code: output.toString(), dependencies: orderAnalysisResultRuntimeDependencies(dependencies) };
}

function sha256(value: string): string {
    return createHash('sha256').update(value, 'utf8').digest('hex');
}

function formatCompilerErrors(errors: Array<string | Error | { message?: string }>): string {
    return errors.map(error => (
        typeof error === 'string' ? error : error.message || String(error)
    )).join('; ');
}

function validateDescriptor(descriptor: SFCDescriptor): void {
    if (!descriptor.template) throw new Error('result.vue must contain a template');
    if (descriptor.template.src || descriptor.script?.src || descriptor.scriptSetup?.src) {
        throw new Error('result.vue cannot reference external source files');
    }
    if (descriptor.customBlocks.length > 0) throw new Error('result.vue custom blocks are not allowed');
    if (descriptor.styles.length > 8) throw new Error('result.vue cannot contain more than 8 style blocks');
    descriptor.styles.forEach((style) => {
        if (style.src) throw new Error('result.vue cannot reference external style files');
        if (style.module) throw new Error('result.vue CSS modules are not allowed');
        if (style.lang && style.lang !== 'css') throw new Error('result.vue only supports plain CSS');
    });
}

function compileModule(source: string, sourceHash: string): { moduleCode: string; css: string } {
    const filename = 'result.vue';
    const id = sourceHash.slice(0, 12);
    const parsed = parse(source, { filename });
    if (parsed.errors.length > 0) {
        throw new Error(`result.vue parse failed: ${formatCompilerErrors(parsed.errors as any[])}`);
    }
    const descriptor = parsed.descriptor;
    validateDescriptor(descriptor);

    const hasScopedStyle = descriptor.styles.some(style => style.scoped);
    const scopeId = hasScopedStyle ? `data-v-${id}` : undefined;
    const compiledScript = descriptor.script || descriptor.scriptSetup
        ? compileScript(descriptor, { id, genDefaultAs: '__sfc__' })
        : null;
    const scriptCode = compiledScript?.content || 'const __sfc__ = {}';
    const template = compileTemplate({
        source: descriptor.template!.content,
        filename,
        id,
        scoped: hasScopedStyle,
        compilerOptions: {
            ...(scopeId ? { scopeId } : {}),
            bindingMetadata: compiledScript?.bindings,
        },
    });
    if (template.errors.length > 0) {
        throw new Error(`result.vue template compilation failed: ${formatCompilerErrors(template.errors as any[])}`);
    }

    const css = descriptor.styles.map((style) => {
        const compiled = compileStyle({
            source: style.content,
            filename,
            id,
            scoped: style.scoped,
        });
        if (compiled.errors.length > 0) {
            throw new Error(`result.vue style compilation failed: ${formatCompilerErrors(compiled.errors as any[])}`);
        }
        return compiled.code;
    }).join('\n');

    return {
        moduleCode: `${scriptCode}\n${template.code}\n__sfc__.render = render;${scopeId ? `\n__sfc__.__scopeId = ${JSON.stringify(scopeId)};` : ''}\nexport default __sfc__;`,
        css,
    };
}

export async function compileAnalysisResultVue(source: string): Promise<CompiledAnalysisResultVue> {
    if (!source.trim()) throw new Error('result.vue cannot be empty');
    if (Buffer.byteLength(source, 'utf8') > 1_000_000) throw new Error('result.vue exceeds the 1 MB source limit');

    const sourceHash = sha256(source);
    const { moduleCode, css } = compileModule(source, sourceHash);
    const transformed = transformModuleToIife(moduleCode);
    return {
        format: 'analysis-result-vue/iife-v1',
        sourceHash,
        codeHash: sha256(`${transformed.code}\n${css}`),
        code: transformed.code,
        css,
        dependencies: transformed.dependencies,
    };
}
