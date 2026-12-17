import { z } from 'zod';
import {
    ImportColumnSplitsSchema,
    ImportDebitCreditMappingsSchema,
} from '../../../../common/schemas';
import type {
    AnyDeclarativeBankStatementAdapterPackage,
    DeclarativeBankStatementAdapterPackage,
    WorkbookBankStatementAdapterPackage,
} from './declarativeTypes';

const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const PACKAGE_ID_PATTERN = /^[a-z][a-z0-9_]{2,63}$/;
const TEMPLATE_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{2,95}$/;
const FIELD_KEY_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;
const DATASET_ID_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;

const nonEmptyText = (max: number) => z.string().trim().min(1).max(max);

const headerMatchRuleSchema = z.object({
    expectedHeaders: z.array(nonEmptyText(120)).min(2).max(128),
    requiredHeaders: z.array(nonEmptyText(120)).max(32).optional(),
    minMatches: z.number().int().min(1).max(128),
    scanRows: z.number().int().min(1).max(500).optional(),
}).strict().superRefine((rule, ctx) => {
    if (rule.minMatches > rule.expectedHeaders.length) {
        ctx.addIssue({
            code: 'custom',
            path: ['minMatches'],
            message: 'minMatches 不能大于 expectedHeaders 数量',
        });
    }

    const expected = new Set(rule.expectedHeaders.map(item => item.trim().toLowerCase()));
    for (const required of rule.requiredHeaders || []) {
        if (!expected.has(required.trim().toLowerCase())) {
            ctx.addIssue({
                code: 'custom',
                path: ['requiredHeaders'],
                message: `requiredHeaders 中的“${required}”必须同时出现在 expectedHeaders`,
            });
        }
    }
});

const confidenceSchema = z.object({
    withContext: z.number().min(1).max(100),
    withoutContext: z.number().min(1).max(100),
}).strict().superRefine((confidence, ctx) => {
    if (confidence.withContext < confidence.withoutContext) {
        ctx.addIssue({
            code: 'custom',
            path: ['withContext'],
            message: 'withContext 不能低于 withoutContext',
        });
    }
});

const detectRuleSchema = z.object({
    header: headerMatchRuleSchema,
    titleHints: z.array(nonEmptyText(120)).max(32).optional(),
    contextHints: z.array(nonEmptyText(120)).max(64).optional(),
    confidence: confidenceSchema,
    reason: nonEmptyText(300),
}).strict();

const contextRowsRuleSchema = z.object({
    includeRowsBeforeHeader: z.boolean().optional(),
    includeContextRowsAfterHeader: z.boolean().optional(),
}).strict();

const dataRowsRuleSchema = z.object({
    skipBlankRows: z.boolean().optional(),
    skipRepeatedHeader: z.boolean().optional(),
    skipContextRows: z.boolean().optional(),
    stopAtFirstBlankAfterData: z.boolean().optional(),
    footerStartHints: z.array(nonEmptyText(120)).max(64).optional(),
}).strict();

const normalizeRuleSchema = z.object({
    header: headerMatchRuleSchema,
    contextRows: contextRowsRuleSchema.optional(),
    dataRows: dataRowsRuleSchema.optional(),
    warnings: z.array(nonEmptyText(500)).max(32).optional(),
}).strict();

const adapterDefinitionSchema = z.object({
    detect: detectRuleSchema,
    normalize: normalizeRuleSchema,
}).strict();

const defaultValueSchema = z.union([
    z.string().max(500),
    z.number().finite(),
    z.boolean(),
]);

const templateSchema = z.object({
    id: z.string().regex(TEMPLATE_ID_PATTERN, '模板 ID 只能包含字母、数字、下划线和连字符'),
    name: nonEmptyText(100),
    mappings: z.record(
        nonEmptyText(120),
        z.string().regex(FIELD_KEY_PATTERN, '标准字段 key 格式无效'),
    ).refine(value => Object.keys(value).length > 0, '字段映射不能为空'),
    defaults: z.record(
        z.string().regex(FIELD_KEY_PATTERN, '默认值字段 key 格式无效'),
        defaultValueSchema,
    ).optional(),
    columnSplits: ImportColumnSplitsSchema.optional(),
    debitCreditMappings: ImportDebitCreditMappingsSchema.optional(),
}).strict();

const targetAppSchema = z.object({
    minVersion: z.string().regex(SEMVER_PATTERN, 'minVersion 必须是语义化版本').optional(),
    maxTestedVersion: z.string().regex(SEMVER_PATTERN, 'maxTestedVersion 必须是语义化版本').optional(),
}).strict();

const derivedFromSchema = z.object({
    adapterId: z.string().regex(PACKAGE_ID_PATTERN, '来源适配器 ID 格式无效'),
    packageVersion: z.string().regex(SEMVER_PATTERN, '来源 packageVersion 必须是语义化版本').optional(),
}).strict();

export const declarativeBankStatementAdapterPackageSchema = z.object({
    schemaVersion: z.literal('import-adapter/v1'),
    packageVersion: z.string().regex(SEMVER_PATTERN, 'packageVersion 必须是语义化版本'),
    id: z.string().regex(PACKAGE_ID_PATTERN, '适配包 ID 必须为小写字母开头的字母、数字或下划线'),
    name: nonEmptyText(100),
    dataType: z.literal('bank'),
    fileTypes: z.array(z.enum(['xlsx', 'xls', 'csv'])).min(1).max(3),
    targetApp: targetAppSchema.optional(),
    derivedFrom: derivedFromSchema.optional(),
    adapter: adapterDefinitionSchema,
    templates: z.array(templateSchema).length(1, 'v1 每个适配包必须且只能包含一个字段模板'),
}).strict();

const datasetFieldRefSchema = z.object({
    dataset: z.string().regex(DATASET_ID_PATTERN, '数据集 ID 格式无效'),
    field: z.string().regex(FIELD_KEY_PATTERN, '数据集字段格式无效'),
}).strict();

const workbookDatasetSchema = z.object({
    id: z.string().regex(DATASET_ID_PATTERN, '数据集 ID 格式无效'),
    role: z.enum(['transaction', 'lookup']),
    required: z.boolean().optional(),
    allowMultiple: z.boolean().optional(),
    detect: z.object({
        header: headerMatchRuleSchema,
        sheetNameHints: z.array(nonEmptyText(120)).max(32).optional(),
        confidence: confidenceSchema,
        reason: nonEmptyText(300),
    }).strict(),
    extract: z.object({
        kind: z.enum(['table', 'key_value']),
        header: headerMatchRuleSchema,
        dataRows: dataRowsRuleSchema.optional(),
    }).strict(),
    fields: z.record(
        z.string().regex(FIELD_KEY_PATTERN, '数据集字段格式无效'),
        z.array(nonEmptyText(120)).min(1).max(32),
    ).refine(value => Object.keys(value).length > 0, '数据集字段不能为空'),
}).strict();

const workbookRelationSchema = z.object({
    id: z.string().regex(DATASET_ID_PATTERN, '关系 ID 格式无效'),
    from: datasetFieldRefSchema,
    to: datasetFieldRefSchema,
    normalizer: z.enum(['text', 'account_number', 'card_number', 'id_card']),
    cardinality: z.literal('many_to_one'),
}).strict();

const workbookEnrichmentSchema = z.object({
    targetField: z.string().regex(FIELD_KEY_PATTERN, '标准字段 key 格式无效'),
    required: z.boolean().optional(),
    sources: z.array(datasetFieldRefSchema.extend({
        via: z.array(z.string().regex(DATASET_ID_PATTERN, '关系 ID 格式无效')).max(16).optional(),
        validator: z.enum(['non_empty', 'account_number', 'card_number', 'id_card', 'phone']).optional(),
    }).strict()).min(1).max(16),
}).strict();

export const workbookBankStatementAdapterPackageSchema = z.object({
    schemaVersion: z.literal('import-adapter/v2'),
    packageVersion: z.string().regex(SEMVER_PATTERN, 'packageVersion 必须是语义化版本'),
    id: z.string().regex(PACKAGE_ID_PATTERN, '适配包 ID 必须为小写字母开头的字母、数字或下划线'),
    name: nonEmptyText(100),
    dataType: z.literal('bank'),
    fileTypes: z.array(z.enum(['xlsx', 'xls', 'csv'])).min(1).max(3),
    targetApp: targetAppSchema.optional(),
    derivedFrom: derivedFromSchema.optional(),
    workbook: z.object({
        transactionDataset: z.string().regex(DATASET_ID_PATTERN, '交易数据集 ID 格式无效'),
        datasets: z.array(workbookDatasetSchema).min(1).max(32),
        relations: z.array(workbookRelationSchema).max(64).optional(),
        enrichments: z.array(workbookEnrichmentSchema).max(128).optional(),
    }).strict(),
    templates: z.array(templateSchema).length(1, 'v2 每个适配包必须且只能包含一个字段模板'),
}).strict().superRefine((packageDefinition, ctx) => {
    const datasets = new Map<string, any>();
    packageDefinition.workbook.datasets.forEach((dataset, index) => {
        if (datasets.has(dataset.id)) {
            ctx.addIssue({ code: 'custom', path: ['workbook', 'datasets', index, 'id'], message: `数据集 ID 重复：${dataset.id}` });
        }
        datasets.set(dataset.id, dataset);
    });

    const transactionDataset = datasets.get(packageDefinition.workbook.transactionDataset);
    if (!transactionDataset || transactionDataset.role !== 'transaction') {
        ctx.addIssue({ code: 'custom', path: ['workbook', 'transactionDataset'], message: 'transactionDataset 必须引用 role=transaction 的数据集' });
    }

    const relations = new Map<string, any>();
    (packageDefinition.workbook.relations || []).forEach((relation, index) => {
        if (relations.has(relation.id)) {
            ctx.addIssue({ code: 'custom', path: ['workbook', 'relations', index, 'id'], message: `关系 ID 重复：${relation.id}` });
        }
        relations.set(relation.id, relation);
        for (const [side, ref] of [['from', relation.from], ['to', relation.to]] as const) {
            const dataset = datasets.get(ref.dataset);
            if (!dataset || !Object.prototype.hasOwnProperty.call(dataset.fields, ref.field)) {
                ctx.addIssue({ code: 'custom', path: ['workbook', 'relations', index, side], message: `关系引用未知数据集字段：${ref.dataset}.${ref.field}` });
            }
        }
    });

    (packageDefinition.workbook.enrichments || []).forEach((enrichment, enrichmentIndex) => {
        enrichment.sources.forEach((source, sourceIndex) => {
            const dataset = datasets.get(source.dataset);
            if (!dataset || !Object.prototype.hasOwnProperty.call(dataset.fields, source.field)) {
                ctx.addIssue({ code: 'custom', path: ['workbook', 'enrichments', enrichmentIndex, 'sources', sourceIndex], message: `补全来源引用未知数据集字段：${source.dataset}.${source.field}` });
            }
            let currentDataset = packageDefinition.workbook.transactionDataset;
            for (const relationId of source.via || []) {
                const relation = relations.get(relationId);
                if (!relation || relation.from.dataset !== currentDataset) {
                    ctx.addIssue({ code: 'custom', path: ['workbook', 'enrichments', enrichmentIndex, 'sources', sourceIndex, 'via'], message: `补全关系链无效：${relationId}` });
                    break;
                }
                currentDataset = relation.to.dataset;
            }
            if ((source.via || []).length > 0 && currentDataset !== source.dataset) {
                ctx.addIssue({ code: 'custom', path: ['workbook', 'enrichments', enrichmentIndex, 'sources', sourceIndex], message: `补全关系链未到达数据集：${source.dataset}` });
            }
            if ((source.via || []).length === 0 && source.dataset !== packageDefinition.workbook.transactionDataset) {
                ctx.addIssue({ code: 'custom', path: ['workbook', 'enrichments', enrichmentIndex, 'sources', sourceIndex], message: '非交易数据集补全来源必须声明 via 关系链' });
            }
        });
    });
});

export const importAdapterPackageSchema = z.discriminatedUnion('schemaVersion', [
    declarativeBankStatementAdapterPackageSchema,
    workbookBankStatementAdapterPackageSchema,
]);

export interface DeclarativePackageParseResult {
    success: boolean;
    packageDefinition?: AnyDeclarativeBankStatementAdapterPackage;
    errors: string[];
}

export function parseDeclarativeBankStatementAdapterPackage(
    input: unknown,
): DeclarativePackageParseResult {
    const result = importAdapterPackageSchema.safeParse(input);
    if (result.success) {
        return {
            success: true,
            packageDefinition: result.data as DeclarativeBankStatementAdapterPackage | WorkbookBankStatementAdapterPackage,
            errors: [],
        };
    }

    return {
        success: false,
        errors: result.error.issues.map(issue => {
            const path = issue.path.length > 0 ? issue.path.join('.') : '$';
            return `${path}: ${issue.message}`;
        }),
    };
}
