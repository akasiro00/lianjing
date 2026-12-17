import fs from 'node:fs';
import path from 'node:path';

import type { AnalysisPluginV1Package } from '../../../common/analysisPluginV1';
import { resolvePluginPaths } from '../plugin/pluginPaths';
import {
    createGenericResultVue,
    loadAnalysisPluginV1SourcePackage,
} from './analysisPluginV1PackageService';
import { compileAnalysisResultVue, type CompiledAnalysisResultVue } from './resultVueCompiler';

interface SystemPackageRecord {
    packageDefinition: AnalysisPluginV1Package;
    resultArtifact: Promise<CompiledAnalysisResultVue>;
    catalog: Record<string, unknown>;
}

function readAuthorManifest(packageDir: string): Record<string, unknown> {
    const manifestPath = path.join(packageDir, 'manifest.json');
    const input = JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/, ''));
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new Error(`${manifestPath} 必须包含 JSON 对象`);
    }
    return input as Record<string, unknown>;
}

function catalogEntry(
    packageDefinition: AnalysisPluginV1Package,
    authorManifest: Record<string, unknown>,
): Record<string, unknown> {
    const { manifest } = packageDefinition;
    const ui = authorManifest.ui && typeof authorManifest.ui === 'object' && !Array.isArray(authorManifest.ui)
        ? authorManifest.ui as Record<string, unknown>
        : {};
    return {
        id: manifest.id,
        name: manifest.name,
        version: packageDefinition.packageVersion,
        packageVersion: packageDefinition.packageVersion,
        description: manifest.description,
        category: manifest.category,
        icon: manifest.icon,
        tags: manifest.tags || [],
        order: authorManifest.order,
        source: 'system',
        protocol: 'analysis-plugin/v1',
        resultMode: manifest.result.mode,
        params: manifest.params,
        scope: manifest.scope,
        capabilities: manifest.capabilities,
        deletable: false,
        ui: {
            showInAnalysisSidebar: ui.showInAnalysisSidebar === true
                || manifest.category === 'analysis-center',
            icon: ui.icon || manifest.icon,
            order: ui.order ?? authorManifest.order,
            resultView: { type: 'analysis-plugin-v1', mode: manifest.result.mode },
        },
    };
}

export class SystemAnalysisPluginV1Registry {
    private readonly records = new Map<string, SystemPackageRecord>();

    constructor(root = resolvePluginPaths().systemPluginsPath) {
        if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
            throw new Error(`System analysis plugin directory not found: ${root}`);
        }
        const packageDirectories = fs.readdirSync(root, { withFileTypes: true })
            .filter(entry => entry.isDirectory())
            .map(entry => path.join(root, entry.name))
            .sort((left, right) => left.localeCompare(right, 'en'));
        for (const packageDir of packageDirectories) {
            const authorManifest = readAuthorManifest(packageDir);
            const { packageDefinition } = loadAnalysisPluginV1SourcePackage(packageDir);
            if (this.records.has(packageDefinition.manifest.id)) {
                throw new Error(`Duplicate system analysis plugin id: ${packageDefinition.manifest.id}`);
            }
            this.add(packageDefinition, authorManifest);
        }
    }

    ids(): string[] {
        return Array.from(this.records.keys());
    }

    list(): Record<string, unknown>[] {
        return Array.from(this.records.values()).map(record => record.catalog);
    }

    async get(pluginId: string): Promise<{
        packageDefinition: AnalysisPluginV1Package;
        resultArtifact: CompiledAnalysisResultVue;
    } | undefined> {
        const record = this.records.get(pluginId);
        if (!record) return undefined;
        return {
            packageDefinition: record.packageDefinition,
            resultArtifact: await record.resultArtifact,
        };
    }

    getPackage(pluginId: string): AnalysisPluginV1Package | undefined {
        return this.records.get(pluginId)?.packageDefinition;
    }

    private add(
        packageDefinition: AnalysisPluginV1Package,
        authorManifest: Record<string, unknown>,
    ): void {
        const sourceCode = packageDefinition.manifest.result.mode === 'vue'
            ? packageDefinition.files['result.vue'] || ''
            : createGenericResultVue(packageDefinition);
        const resultArtifact = compileAnalysisResultVue(sourceCode);
        // 注册时即发起编译但可能无人立刻 await：提前订阅 rejection 避免启动期 unhandledRejection。
        // 错误仍保留在原 promise 上，get() await 时照常抛出并被上层处理
        resultArtifact.catch((error) => {
            console.warn(`[SystemAnalysisV1] 插件 ${packageDefinition.manifest.id} 的 result.vue 编译失败（使用时将报错）:`, error?.message || error);
        });
        this.records.set(packageDefinition.manifest.id, {
            packageDefinition,
            resultArtifact,
            catalog: catalogEntry(packageDefinition, authorManifest),
        });
    }
}

export const systemAnalysisPluginV1Registry = new SystemAnalysisPluginV1Registry();
