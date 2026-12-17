import crypto from 'crypto';
import type { DeriveImportAdapterRequest } from '../../../../common/types';
import type {
    DeclarativeBankStatementAdapterPackage,
    DeclarativeFieldTemplateDefinition,
    ImportAdapterDefaultValue,
} from './declarativeTypes';

function uniqueHeaders(headers: string[], excluded: Set<string>): string[] {
    return [...new Set(headers
        .map(header => String(header || '').trim())
        .filter(header => header && !excluded.has(header)))]
        .slice(0, 128);
}

function createPackageId(baseAdapterId?: string): string {
    const base = String(baseAdapterId || 'flat_statement')
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 38) || 'flat_statement';
    return `user_${base}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`.slice(0, 64);
}

function buildTemplate(
    packageId: string,
    request: DeriveImportAdapterRequest,
    allowedFieldKeys: Set<string>,
    baseTemplate?: DeclarativeFieldTemplateDefinition,
): DeclarativeFieldTemplateDefinition {
    const visibleHeaders = new Set(request.headers.map(header => String(header || '').trim()));
    const sourceMappings: Record<string, string> = Object.fromEntries(
        Object.entries(baseTemplate?.mappings || {})
            .filter(([sourceHeader]) => !visibleHeaders.has(sourceHeader)),
    );
    const defaults: Record<string, ImportAdapterDefaultValue> = {
        ...(baseTemplate?.defaults || {}),
    };
    const columnSplits = structuredClone(
        request.columnSplits === undefined
            ? (baseTemplate?.columnSplits || [])
            : request.columnSplits,
    );
    const debitCreditMappings = structuredClone(
        request.debitCreditMappings === undefined
            ? (baseTemplate?.debitCreditMappings || {})
            : request.debitCreditMappings,
    );
    const customValues = request.customValues || {};

    for (const [fieldKey, value] of Object.entries(request.defaults || {})) {
        if (!allowedFieldKeys.has(fieldKey)) {
            throw new Error(`默认值包含未知标准字段：${fieldKey}`);
        }
        if (!['string', 'number', 'boolean'].includes(typeof value)) {
            throw new Error(`标准字段“${fieldKey}”的默认值类型不受支持`);
        }
        defaults[fieldKey] = value as ImportAdapterDefaultValue;
    }

    for (const [fieldKey, rawHeaders] of Object.entries(request.mapping || {})) {
        if (fieldKey.startsWith('_custom_')) {
            throw new Error('动态额外字段暂不能保存为 v1 适配方案，请先映射到系统标准字段');
        }
        if (!allowedFieldKeys.has(fieldKey)) {
            throw new Error(`字段映射包含未知标准字段：${fieldKey}`);
        }

        for (const header of Array.isArray(rawHeaders) ? rawHeaders : [rawHeaders]) {
            const sourceHeader = String(header || '').trim();
            if (!sourceHeader) continue;
            const customValue = customValues[sourceHeader];
            if (customValue !== undefined) {
                if (!['string', 'number', 'boolean'].includes(typeof customValue)) {
                    throw new Error(`自定义列“${sourceHeader}”的默认值类型不受支持`);
                }
                defaults[fieldKey] = customValue as ImportAdapterDefaultValue;
                continue;
            }
            sourceMappings[sourceHeader] = fieldKey;
        }
    }

    if (Object.keys(sourceMappings).length === 0) {
        throw new Error('适配方案至少需要一个来自样本表头的字段映射');
    }

    return {
        id: `${packageId}_template`.slice(0, 96),
        name: request.name.trim(),
        mappings: sourceMappings,
        ...(Object.keys(defaults).length > 0 ? { defaults } : {}),
        ...(columnSplits.length > 0 ? { columnSplits } : {}),
        ...(Object.keys(debitCreditMappings).length > 0 ? { debitCreditMappings } : {}),
    };
}

export function buildDerivedImportAdapterPackage(
    request: DeriveImportAdapterRequest,
    sampleFileType: 'xlsx' | 'xls' | 'csv',
    dataConfig: any,
    basePackage?: DeclarativeBankStatementAdapterPackage,
): DeclarativeBankStatementAdapterPackage {
    const packageId = createPackageId(basePackage?.id || request.baseAdapterId);
    const allowedFieldKeys = new Set<string>((dataConfig?.bank?.fields || []).map((field: any) => field.key));
    const template = buildTemplate(
        packageId,
        request,
        allowedFieldKeys,
        basePackage?.templates[0],
    );

    if (basePackage) {
        return {
            ...structuredClone(basePackage),
            id: packageId,
            name: request.name.trim(),
            packageVersion: '1.0.0',
            fileTypes: [...new Set([...basePackage.fileTypes, sampleFileType])],
            derivedFrom: {
                adapterId: basePackage.id,
                packageVersion: basePackage.packageVersion,
            },
            templates: [template],
        };
    }

    const excludedHeaders = new Set(Object.keys(request.customValues || {}));
    const expectedHeaders = uniqueHeaders(request.headers, excludedHeaders);
    if (expectedHeaders.length < 2) {
        throw new Error('平面表适配方案至少需要两个真实样本表头');
    }

    const requiredFieldKeys = new Set<string>((dataConfig?.bank?.fields || [])
        .filter((field: any) => field.required)
        .map((field: any) => field.key));
    const requiredHeaders = [
        ...Object.entries(template.mappings)
        .filter(([, fieldKey]) => requiredFieldKeys.has(fieldKey))
        .map(([header]) => header),
        ...(template.columnSplits || [])
            .filter(rule => requiredFieldKeys.has(rule.firstTargetField)
                || requiredFieldKeys.has(rule.secondTargetField))
            .map(rule => rule.sourceHeader),
    ].filter((header, index, all) => all.indexOf(header) === index).slice(0, 32);
    const minMatches = Math.min(
        expectedHeaders.length,
        Math.max(2, requiredHeaders.length, Math.ceil(expectedHeaders.length * 0.7)),
    );
    const headerRule = {
        scanRows: 50,
        expectedHeaders,
        ...(requiredHeaders.length > 0 ? { requiredHeaders } : {}),
        minMatches,
    };

    return {
        schemaVersion: 'import-adapter/v1',
        packageVersion: '1.0.0',
        id: packageId,
        name: request.name.trim(),
        dataType: 'bank',
        fileTypes: [sampleFileType],
        adapter: {
            detect: {
                header: headerRule,
                confidence: { withContext: 88, withoutContext: 82 },
                reason: `识别到“${request.name.trim()}”平面表结构`,
            },
            normalize: {
                header: headerRule,
                contextRows: {
                    includeRowsBeforeHeader: false,
                    includeContextRowsAfterHeader: false,
                },
                dataRows: {
                    skipBlankRows: true,
                    skipRepeatedHeader: true,
                    skipContextRows: true,
                },
            },
        },
        templates: [template],
    };
}
