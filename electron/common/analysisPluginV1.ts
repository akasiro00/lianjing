import { z } from 'zod';

const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const PLUGIN_ID_PATTERN = /^[a-z][a-z0-9._-]{2,127}$/;
const KEY_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;
const SOURCE_MAX_LENGTH = 1_000_000;
const PACKAGE_JSON_MAX_LENGTH = 5_000_000;
const JSON_MAX_DEPTH = 8;
const JSON_MAX_ARRAY_ITEMS = 1000;
const JSON_MAX_OBJECT_PROPERTIES = 256;

const nonEmptyText = (max: number) => z.string().trim().min(1).max(max);
const keySchema = z.string().regex(KEY_PATTERN, 'key 必须为小写字母开头的字母、数字或下划线');
const paramKeySchema = z.string().regex(/^[a-z][A-Za-z0-9_]{1,63}$/, '参数 key 必须为小写字母开头的字母、数字或下划线');
const jsonScalarSchema = z.union([z.string(), z.number().finite(), z.boolean(), z.null()]);

function createJsonValueSchema(depth: number): z.ZodType<unknown> {
    if (depth <= 0) {
        return jsonScalarSchema;
    }
    const nested = createJsonValueSchema(depth - 1);
    return z.union([
        jsonScalarSchema,
        z.array(nested).max(JSON_MAX_ARRAY_ITEMS),
        z.record(z.string().max(128), nested).superRefine((value, ctx) => {
            if (Object.keys(value).length > JSON_MAX_OBJECT_PROPERTIES) {
                ctx.addIssue({ code: 'custom', path: [], message: `JSON 对象属性不能超过 ${JSON_MAX_OBJECT_PROPERTIES} 个` });
            }
        }),
    ]);
}

const jsonValueSchema = createJsonValueSchema(JSON_MAX_DEPTH);

const uniqueTextArray = (maxItems: number) => z.array(keySchema).max(maxItems).superRefine((values, ctx) => {
    const seen = new Set<string>();
    values.forEach((value, index) => {
        if (seen.has(value)) {
            ctx.addIssue({ code: 'custom', path: [index], message: `字段重复：${value}` });
        }
        seen.add(value);
    });
});

const dataCapabilitySchema = z.object({
    requiredFields: uniqueTextArray(256).default([]),
    optionalFields: uniqueTextArray(256).default([]),
}).strict().superRefine((capability, ctx) => {
    if (capability.requiredFields.length + capability.optionalFields.length === 0) {
        ctx.addIssue({ code: 'custom', path: [], message: '数据类型能力必须至少声明一个字段' });
    }
    const required = new Set(capability.requiredFields);
    capability.optionalFields.forEach((field, index) => {
        if (required.has(field)) {
            ctx.addIssue({
                code: 'custom',
                path: ['optionalFields', index],
                message: `字段不能同时声明为 required 和 optional：${field}`,
            });
        }
    });
});

const selectionSubjectSchema = z.object({
    id: z.union([z.string().min(1).max(128), z.number().int()]),
    type: z.enum(['person', 'company', 'bankCard', 'other']),
    name: z.string().max(200).optional(),
}).strict();

const selectionSchema = z.object({
    subjects: z.array(selectionSubjectSchema).max(200).default([]),
    bankCards: z.array(z.string().min(1).max(128)).max(500).default([]),
}).strict();

const stringParamSchema = z.object({
    key: paramKeySchema,
    label: nonEmptyText(100),
    description: z.string().max(500).optional(),
    type: z.enum(['string', 'text', 'date']),
    required: z.boolean().optional(),
    default: z.string().max(10_000).optional(),
    placeholder: z.string().max(200).optional(),
}).strict();

const numberParamSchema = z.object({
    key: paramKeySchema,
    label: nonEmptyText(100),
    description: z.string().max(500).optional(),
    type: z.literal('number'),
    required: z.boolean().optional(),
    default: z.number().finite().optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    step: z.number().finite().positive().optional(),
}).strict().superRefine((param, ctx) => {
    if (param.min !== undefined && param.max !== undefined && param.max < param.min) {
        ctx.addIssue({ code: 'custom', path: ['max'], message: 'max 不能小于 min' });
    }
    if (param.default !== undefined && param.min !== undefined && param.default < param.min) {
        ctx.addIssue({ code: 'custom', path: ['default'], message: 'default 不能小于 min' });
    }
    if (param.default !== undefined && param.max !== undefined && param.default > param.max) {
        ctx.addIssue({ code: 'custom', path: ['default'], message: 'default 不能大于 max' });
    }
});

const booleanParamSchema = z.object({
    key: paramKeySchema,
    label: nonEmptyText(100),
    description: z.string().max(500).optional(),
    type: z.literal('boolean'),
    required: z.boolean().optional(),
    default: z.boolean().optional(),
}).strict();

const optionSchema = z.object({
    label: nonEmptyText(100),
    value: jsonScalarSchema,
}).strict();

function reportDuplicateOptions(
    options: Array<{ value: string | number | boolean | null }>,
    ctx: z.RefinementCtx,
): void {
    const seen = new Set<string>();
    options.forEach((option, index) => {
        const serialized = JSON.stringify(option.value);
        if (seen.has(serialized)) {
            ctx.addIssue({ code: 'custom', path: ['options', index, 'value'], message: 'options 不能包含重复值' });
        }
        seen.add(serialized);
    });
}

const selectParamSchema = z.object({
    key: paramKeySchema,
    label: nonEmptyText(100),
    description: z.string().max(500).optional(),
    type: z.literal('select'),
    required: z.boolean().optional(),
    default: jsonScalarSchema.optional(),
    options: z.array(optionSchema).min(1).max(200),
}).strict().superRefine((param, ctx) => {
    reportDuplicateOptions(param.options, ctx);
    const serializedOptions = new Set(param.options.map(option => JSON.stringify(option.value)));
    if (param.default !== undefined && !serializedOptions.has(JSON.stringify(param.default))) {
        ctx.addIssue({ code: 'custom', path: ['default'], message: 'default 必须存在于 options 中' });
    }
});

const multiSelectParamSchema = z.object({
    key: paramKeySchema,
    label: nonEmptyText(100),
    description: z.string().max(500).optional(),
    type: z.literal('multiSelect'),
    required: z.boolean().optional(),
    default: z.array(jsonScalarSchema).max(200).optional(),
    options: z.array(optionSchema).min(1).max(200),
}).strict().superRefine((param, ctx) => {
    reportDuplicateOptions(param.options, ctx);
    const serializedOptions = new Set(param.options.map(option => JSON.stringify(option.value)));
    (param.default || []).forEach((value, index) => {
        if (!serializedOptions.has(JSON.stringify(value))) {
            ctx.addIssue({ code: 'custom', path: ['default', index], message: 'default 值必须存在于 options 中' });
        }
    });
});

const dateRangeParamSchema = z.object({
    key: paramKeySchema,
    label: nonEmptyText(100),
    description: z.string().max(500).optional(),
    type: z.literal('dateRange'),
    required: z.boolean().optional(),
    default: z.tuple([z.string().max(40), z.string().max(40)]).optional(),
}).strict();

export const analysisPluginParamSchema = z.discriminatedUnion('type', [
    stringParamSchema,
    numberParamSchema,
    booleanParamSchema,
    selectParamSchema,
    multiSelectParamSchema,
    dateRangeParamSchema,
]);

const genericColumnSchema = z.object({
    key: paramKeySchema,
    label: nonEmptyText(100),
    format: z.enum(['text', 'number', 'currency', 'date', 'datetime', 'percent', 'boolean']).optional(),
    width: z.number().int().min(60).max(1000).optional(),
    align: z.enum(['left', 'center', 'right']).optional(),
}).strict();

const genericResultSchema = z.object({
    mode: z.literal('generic'),
    dataset: keySchema,
    columns: z.array(genericColumnSchema).min(1).max(128),
}).strict();

const vueResultSchema = z.object({
    mode: z.literal('vue'),
    entry: z.literal('result.vue'),
}).strict();

const outputColumnTypeSchema = z.enum(['text', 'number', 'currency', 'date', 'datetime', 'percent', 'boolean']);
const declarativeValueSchema = z.union([
    jsonScalarSchema,
    z.array(jsonScalarSchema).max(200),
    z.object({ param: paramKeySchema }).strict(),
]);
const declarativeFilterSchema = z.object({
    field: keySchema,
    op: z.enum(['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'contains', 'in', 'between']),
    value: declarativeValueSchema,
}).strict();
const declarativeFieldColumnSchema = z.object({
    kind: z.literal('field'),
    field: keySchema,
    key: keySchema,
    label: nonEmptyText(100),
    type: outputColumnTypeSchema,
}).strict();
const declarativeAggregateColumnSchema = z.object({
    kind: z.literal('aggregate'),
    aggregate: z.enum(['count', 'sum', 'avg', 'min', 'max']),
    field: keySchema.optional(),
    key: keySchema,
    label: nonEmptyText(100),
    type: outputColumnTypeSchema,
}).strict().superRefine((column, ctx) => {
    if (column.aggregate !== 'count' && !column.field) {
        ctx.addIssue({ code: 'custom', path: ['field'], message: `${column.aggregate} 聚合必须声明 field` });
    }
});
const declarativeQuerySchema = z.object({
    dataType: keySchema,
    dataset: z.object({ name: keySchema, label: nonEmptyText(100) }).strict(),
    columns: z.array(z.discriminatedUnion('kind', [
        declarativeFieldColumnSchema,
        declarativeAggregateColumnSchema,
    ])).min(1).max(128),
    where: z.array(declarativeFilterSchema).max(64).default([]),
    having: z.array(z.object({
        key: keySchema,
        op: z.enum(['eq', 'ne', 'gt', 'gte', 'lt', 'lte']),
        value: declarativeValueSchema,
    }).strict()).max(32).default([]),
    orderBy: z.array(z.object({
        key: keySchema,
        direction: z.enum(['asc', 'desc']),
    }).strict()).max(32).default([]),
}).strict();
const executionSchema = z.discriminatedUnion('mode', [
    z.object({ mode: z.literal('sandbox-js') }).strict(),
    z.object({ mode: z.literal('declarative-query'), query: declarativeQuerySchema }).strict(),
]);

const budgetSchema = z.object({
    maxDurationMs: z.number().int().min(100).max(3_600_000),
    maxQueries: z.number().int().min(1).max(10_000),
    maxRowsRead: z.number().int().min(1).max(10_000_000),
    maxResultRows: z.number().int().min(1).max(1_000_000),
    maxMemoryMb: z.number().int().min(16).max(2048),
    maxTempStorageMb: z.number().int().min(1).max(4096),
}).strict();

const scopeSchema = z.object({
    subjectTypes: z.array(z.enum(['person', 'company', 'bankCard', 'other'])).max(4),
    allowGlobal: z.boolean(),
    minSelections: z.number().int().min(0).max(500),
    maxSelections: z.number().int().min(0).max(500),
}).strict().superRefine((scope, ctx) => {
    if (scope.maxSelections < scope.minSelections) {
        ctx.addIssue({ code: 'custom', path: ['maxSelections'], message: 'maxSelections 不能小于 minSelections' });
    }
    if (!scope.allowGlobal && scope.minSelections === 0) {
        ctx.addIssue({ code: 'custom', path: ['minSelections'], message: '不允许全案分析时 minSelections 必须大于 0' });
    }
    if (!scope.allowGlobal && scope.subjectTypes.length === 0) {
        ctx.addIssue({ code: 'custom', path: ['subjectTypes'], message: '不允许全案分析时必须声明分析对象类型' });
    }
});

const manifestSchema = z.object({
    id: z.string().regex(PLUGIN_ID_PATTERN, '算法 ID 格式无效').refine(value => !value.includes('..'), '算法 ID 不能包含连续点'),
    name: nonEmptyText(100),
    description: z.string().max(1000).optional(),
    category: z.string().max(100).optional(),
    icon: z.string().max(100).optional(),
    tags: z.array(nonEmptyText(50)).max(20).optional(),
    scope: scopeSchema,
    capabilities: z.object({
        data: z.record(keySchema, dataCapabilitySchema).refine(
            value => Object.keys(value).length > 0 && Object.keys(value).length <= 32,
            '必须声明 1 到 32 个数据类型能力',
        ),
        resultActions: z.array(z.enum([
            'queryDataset',
            'openTransactionRows',
            'exportDataset',
            'showMessage',
        ])).max(4).default([]),
    }).strict(),
    params: z.array(analysisPluginParamSchema).max(64).default([]),
    budget: budgetSchema,
    result: z.discriminatedUnion('mode', [genericResultSchema, vueResultSchema]),
    execution: executionSchema.optional(),
}).strict();

const testSchema = z.object({
    id: keySchema,
    kind: z.enum(['empty', 'match']),
    selection: selectionSchema,
    params: z.record(paramKeySchema, jsonValueSchema),
    fixtures: z.record(keySchema, z.array(z.record(keySchema, jsonValueSchema)).max(500)),
    expect: z.object({
        success: z.boolean(),
        datasets: z.array(keySchema).max(32).optional(),
    }).strict(),
}).strict();

export const analysisPluginV1PackageSchema = z.object({
    schemaVersion: z.literal('analysis-plugin/v1'),
    packageVersion: z.string().regex(SEMVER_PATTERN, 'packageVersion 必须是语义化版本'),
    manifest: manifestSchema,
    files: z.object({
        'algorithm.js': z.string().min(1).max(SOURCE_MAX_LENGTH).optional(),
        'result.vue': z.string().min(1).max(SOURCE_MAX_LENGTH).optional(),
    }).strict(),
    tests: z.array(testSchema).min(2).max(32),
}).strict().superRefine((packageDefinition, ctx) => {
    const { manifest, files, tests } = packageDefinition;

    if (manifest.result.mode === 'vue' && !files['result.vue']) {
        ctx.addIssue({ code: 'custom', path: ['files', 'result.vue'], message: 'vue 结果模式必须提供 result.vue' });
    }
    if (manifest.result.mode === 'generic' && files['result.vue']) {
        ctx.addIssue({ code: 'custom', path: ['files', 'result.vue'], message: 'generic 结果模式不能包含未使用的 result.vue' });
    }
    const execution = manifest.execution;
    if (execution?.mode !== 'declarative-query' && !files['algorithm.js']) {
        ctx.addIssue({ code: 'custom', path: ['files', 'algorithm.js'], message: 'sandbox-js 执行模式必须提供 algorithm.js' });
    }

    const paramKeys = new Set<string>();
    const paramsByKey = new Map<string, AnalysisPluginParam>();
    manifest.params.forEach((param, index) => {
        if (paramKeys.has(param.key)) {
            ctx.addIssue({ code: 'custom', path: ['manifest', 'params', index, 'key'], message: `参数 key 重复：${param.key}` });
        }
        paramKeys.add(param.key);
        paramsByKey.set(param.key, param);
    });

    if (execution?.mode === 'declarative-query') {
        const query = execution.query;
        const capability = manifest.capabilities.data[query.dataType];
        if (!capability) {
            ctx.addIssue({ code: 'custom', path: ['manifest', 'execution', 'query', 'dataType'], message: `声明式查询使用了未授权数据类型：${query.dataType}` });
        }
        const allowedFields = new Set([
            ...(capability?.requiredFields || []),
            ...(capability?.optionalFields || []),
        ]);
        const outputKeys = new Set<string>();
        query.columns.forEach((column, index) => {
            if (outputKeys.has(column.key)) {
                ctx.addIssue({ code: 'custom', path: ['manifest', 'execution', 'query', 'columns', index, 'key'], message: `声明式输出 key 重复：${column.key}` });
            }
            outputKeys.add(column.key);
            const field = column.kind === 'field' ? column.field : column.field;
            if (field && !allowedFields.has(field)) {
                ctx.addIssue({ code: 'custom', path: ['manifest', 'execution', 'query', 'columns', index, 'field'], message: `声明式查询使用了未授权字段：${query.dataType}.${field}` });
            }
        });
        query.where.forEach((filter, index) => {
            if (!allowedFields.has(filter.field)) {
                ctx.addIssue({ code: 'custom', path: ['manifest', 'execution', 'query', 'where', index, 'field'], message: `声明式过滤使用了未授权字段：${query.dataType}.${filter.field}` });
            }
        });
        query.having.forEach((filter, index) => {
            if (!outputKeys.has(filter.key)) {
                ctx.addIssue({ code: 'custom', path: ['manifest', 'execution', 'query', 'having', index, 'key'], message: `having 使用了未知输出 key：${filter.key}` });
            }
        });
        query.orderBy.forEach((sort, index) => {
            if (!outputKeys.has(sort.key)) {
                ctx.addIssue({ code: 'custom', path: ['manifest', 'execution', 'query', 'orderBy', index, 'key'], message: `orderBy 使用了未知输出 key：${sort.key}` });
            }
        });
        const inspectValue = (value: unknown, path: Array<string | number>) => {
            if (value && typeof value === 'object' && !Array.isArray(value) && 'param' in value) {
                const param = String((value as { param: unknown }).param);
                if (!paramsByKey.has(param)) ctx.addIssue({ code: 'custom', path, message: `声明式查询引用了未声明参数：${param}` });
            }
        };
        query.where.forEach((filter, index) => inspectValue(filter.value, ['manifest', 'execution', 'query', 'where', index, 'value']));
        query.having.forEach((filter, index) => inspectValue(filter.value, ['manifest', 'execution', 'query', 'having', index, 'value']));
        if (manifest.result.mode === 'generic' && manifest.result.dataset !== query.dataset.name) {
            ctx.addIssue({ code: 'custom', path: ['manifest', 'result', 'dataset'], message: 'generic 结果 dataset 必须与声明式查询 dataset.name 一致' });
        }
    }

    const testIds = new Set<string>();
    tests.forEach((test, testIndex) => {
        if (testIds.has(test.id)) {
            ctx.addIssue({ code: 'custom', path: ['tests', testIndex, 'id'], message: `测试 ID 重复：${test.id}` });
        }
        testIds.add(test.id);

        const selectionCount = test.selection.subjects.length + test.selection.bankCards.length;
        if (selectionCount < manifest.scope.minSelections || selectionCount > manifest.scope.maxSelections) {
            ctx.addIssue({
                code: 'custom',
                path: ['tests', testIndex, 'selection'],
                message: `测试选择数量 ${selectionCount} 不符合 scope 范围`,
            });
        }
        test.selection.subjects.forEach((subject, subjectIndex) => {
            if (!manifest.scope.subjectTypes.includes(subject.type)) {
                ctx.addIssue({
                    code: 'custom',
                    path: ['tests', testIndex, 'selection', 'subjects', subjectIndex, 'type'],
                    message: `测试使用了 scope 未声明的对象类型：${subject.type}`,
                });
            }
        });
        if (test.selection.bankCards.length > 0 && !manifest.scope.subjectTypes.includes('bankCard')) {
            ctx.addIssue({
                code: 'custom',
                path: ['tests', testIndex, 'selection', 'bankCards'],
                message: '测试使用了银行卡选择，但 scope 未声明 bankCard',
            });
        }

        for (const key of Object.keys(test.params)) {
            if (!paramsByKey.has(key)) {
                ctx.addIssue({ code: 'custom', path: ['tests', testIndex, 'params', key], message: `测试使用了未声明参数：${key}` });
            }
        }
        manifest.params.forEach((param) => {
            const value = test.params[param.key];
            if (value === undefined) {
                if (param.required && param.default === undefined) {
                    ctx.addIssue({ code: 'custom', path: ['tests', testIndex, 'params', param.key], message: `测试缺少必填参数：${param.key}` });
                }
                return;
            }
            if (!isValidTestParamValue(param, value)) {
                ctx.addIssue({ code: 'custom', path: ['tests', testIndex, 'params', param.key], message: `测试参数值不符合声明类型：${param.key}` });
            }
        });

        for (const dataType of Object.keys(test.fixtures)) {
            const capability = manifest.capabilities.data[dataType];
            if (!capability) {
                ctx.addIssue({ code: 'custom', path: ['tests', testIndex, 'fixtures', dataType], message: `测试使用了未声明的数据类型：${dataType}` });
                continue;
            }
            const allowedFields = new Set([...capability.requiredFields, ...capability.optionalFields]);
            test.fixtures[dataType].forEach((row, rowIndex) => {
                for (const field of Object.keys(row)) {
                    if (!allowedFields.has(field)) {
                        ctx.addIssue({
                            code: 'custom',
                            path: ['tests', testIndex, 'fixtures', dataType, rowIndex, field],
                            message: `测试使用了未声明字段：${dataType}.${field}`,
                        });
                    }
                }
                capability.requiredFields.forEach((field) => {
                    if (!(field in row)) {
                        ctx.addIssue({
                            code: 'custom',
                            path: ['tests', testIndex, 'fixtures', dataType, rowIndex, field],
                            message: `测试行缺少 requiredFields 字段：${dataType}.${field}`,
                        });
                    }
                });
            });
        }

        const fixtureRowCount = Object.values(test.fixtures).reduce((sum, rows) => sum + rows.length, 0);
        if (test.kind === 'empty' && fixtureRowCount !== 0) {
            ctx.addIssue({ code: 'custom', path: ['tests', testIndex, 'fixtures'], message: 'kind=empty 的 fixtures 必须为空' });
        }
        if (test.kind === 'match' && fixtureRowCount === 0) {
            ctx.addIssue({ code: 'custom', path: ['tests', testIndex, 'fixtures'], message: 'kind=match 的 fixtures 必须至少包含一行数据' });
        }
        if (!test.expect.success) {
            ctx.addIssue({ code: 'custom', path: ['tests', testIndex, 'expect', 'success'], message: '必需的 empty/match 场景必须预期执行成功' });
        }
    });

    if (!tests.some(test => test.kind === 'empty')) {
        ctx.addIssue({ code: 'custom', path: ['tests'], message: 'tests 必须包含 kind=empty 的空数据场景' });
    }
    if (!tests.some(test => test.kind === 'match')) {
        ctx.addIssue({ code: 'custom', path: ['tests'], message: 'tests 必须包含 kind=match 的正常命中场景' });
    }
});

export type AnalysisPluginV1Package = z.infer<typeof analysisPluginV1PackageSchema>;
export type AnalysisPluginParam = z.infer<typeof analysisPluginParamSchema>;

export interface AnalysisPluginParamsResolveResult {
    success: boolean;
    values: Record<string, unknown>;
    errors: string[];
}

export function resolveAnalysisPluginV1Params(
    definitions: AnalysisPluginParam[],
    input: unknown,
): AnalysisPluginParamsResolveResult {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return { success: false, values: {}, errors: ['算法参数必须是对象'] };
    }
    const source = input as Record<string, unknown>;
    const definitionsByKey = new Map(definitions.map(definition => [definition.key, definition]));
    const errors = Object.keys(source)
        .filter(key => !definitionsByKey.has(key))
        .map(key => `使用了未声明参数：${key}`);
    const values: Record<string, unknown> = {};

    definitions.forEach((definition) => {
        const hasValue = Object.prototype.hasOwnProperty.call(source, definition.key);
        const value = hasValue ? source[definition.key] : definition.default;
        if (value === undefined) {
            if (definition.required) errors.push(`缺少必填参数：${definition.key}`);
            return;
        }
        if (!isValidTestParamValue(definition, value)) {
            errors.push(`参数值不符合声明：${definition.key}`);
            return;
        }
        values[definition.key] = value;
    });

    return { success: errors.length === 0, values, errors };
}

function isValidTestParamValue(param: AnalysisPluginParam, value: unknown): boolean {
    if (param.type === 'number') {
        return typeof value === 'number'
            && Number.isFinite(value)
            && (param.min === undefined || value >= param.min)
            && (param.max === undefined || value <= param.max);
    }
    if (param.type === 'boolean') {
        return typeof value === 'boolean';
    }
    if (param.type === 'select') {
        return param.options.some(option => JSON.stringify(option.value) === JSON.stringify(value));
    }
    if (param.type === 'multiSelect') {
        return Array.isArray(value) && value.length <= 200 && value.every(item => (
            param.options.some(option => JSON.stringify(option.value) === JSON.stringify(item))
        ));
    }
    if (param.type === 'dateRange') {
        return Array.isArray(value)
            && value.length === 2
            && value.every(item => typeof item === 'string' && item.length <= 40);
    }
    return typeof value === 'string' && value.length <= 10_000;
}

export interface AnalysisPluginV1ParseResult {
    success: boolean;
    packageDefinition?: AnalysisPluginV1Package;
    errors: string[];
}

export function createAnalysisPluginV1JsonSchema(): Record<string, any> {
    const schema = z.toJSONSchema(analysisPluginV1PackageSchema, {
        target: 'draft-2020-12',
    }) as Record<string, any>;
    schema.$id = 'https://sjfx.local/schemas/analysis-plugin-v1.schema.json';
    schema.title = '廉镜 analysis-plugin/v1 算法包';

    const manifest = schema.properties.manifest;
    const scope = manifest.properties.scope;
    const capabilities = manifest.properties.capabilities;
    const dataCapabilities = capabilities.properties.data;
    const dataCapability = dataCapabilities.additionalProperties;
    const tests = schema.properties.tests;

    dataCapabilities.minProperties = 1;
    dataCapabilities.maxProperties = 32;
    dataCapability.properties.requiredFields.uniqueItems = true;
    dataCapability.properties.optionalFields.uniqueItems = true;
    scope.properties.subjectTypes.uniqueItems = true;
    capabilities.properties.resultActions.uniqueItems = true;
    tests.allOf = [
        {
            contains: {
                type: 'object',
                properties: { kind: { const: 'empty' } },
                required: ['kind'],
            },
            minContains: 1,
        },
        {
            contains: {
                type: 'object',
                properties: { kind: { const: 'match' } },
                required: ['kind'],
            },
            minContains: 1,
        },
    ];
    scope.allOf = [{
        if: {
            properties: { allowGlobal: { const: false } },
            required: ['allowGlobal'],
        },
        then: {
            properties: {
                minSelections: { minimum: 1 },
                subjectTypes: { minItems: 1 },
            },
        },
    }];
    schema.allOf = [
        {
            if: {
                properties: {
                    manifest: {
                        properties: {
                            result: {
                                properties: { mode: { const: 'vue' } },
                                required: ['mode'],
                            },
                        },
                        required: ['result'],
                    },
                },
                required: ['manifest'],
            },
            then: {
                properties: {
                    files: { required: ['result.vue'] },
                },
            },
        },
        {
            if: {
                properties: {
                    manifest: {
                        properties: {
                            result: {
                                properties: { mode: { const: 'generic' } },
                                required: ['mode'],
                            },
                        },
                        required: ['result'],
                    },
                },
                required: ['manifest'],
            },
            then: {
                properties: {
                    files: { not: { required: ['result.vue'] } },
                },
            },
        },
        {
            if: {
                properties: {
                    manifest: {
                        properties: {
                            execution: {
                                properties: { mode: { const: 'declarative-query' } },
                                required: ['mode'],
                            },
                        },
                        required: ['execution'],
                    },
                },
                required: ['manifest'],
            },
            else: {
                properties: {
                    files: { required: ['algorithm.js'] },
                },
            },
        },
    ];
    schema['x-sjfx-semanticRules'] = [
        'requiredFields 与 optionalFields 不得重叠',
        'maxSelections 不得小于 minSelections',
        'manifest.params 与 tests.id 必须唯一',
        '测试参数、对象类型、fixtures 数据类型和字段必须全部经过 manifest 声明',
        'empty 场景 fixtures 必须为空，match 场景必须至少包含一行数据',
        'declarative-query 只能引用 capabilities.data 声明的数据类型和字段，参数引用必须存在于 manifest.params',
    ];

    return schema;
}

export function parseAnalysisPluginV1Package(input: unknown): AnalysisPluginV1ParseResult {
    try {
        const serialized = JSON.stringify(input);
        if (serialized === undefined) {
            return { success: false, errors: ['$: 算法包必须是 JSON 可序列化对象'] };
        }
        if (serialized.length > PACKAGE_JSON_MAX_LENGTH) {
            return { success: false, errors: [`$: 算法包 JSON 不能超过 ${PACKAGE_JSON_MAX_LENGTH} 个字符`] };
        }
    } catch (error: any) {
        return { success: false, errors: [`$: 算法包无法安全序列化：${error.message}`] };
    }

    const result = analysisPluginV1PackageSchema.safeParse(input);
    if (result.success) {
        return { success: true, packageDefinition: result.data, errors: [] };
    }

    return {
        success: false,
        errors: result.error.issues.map(issue => {
            const path = issue.path.length > 0 ? issue.path.join('.') : '$';
            return `${path}: ${issue.message}`;
        }),
    };
}

export interface AnalysisPluginV1DryRunResult {
    id: string;
    kind: 'empty' | 'match' | 'cancel';
    success: boolean;
    durationMs: number;
    error?: string;
}

export interface AnalysisPluginV1CompilationReport {
    mode: 'generic' | 'vue';
    sourceHash?: string;
    codeHash?: string;
    dependencies: string[];
}

export interface AnalysisPluginV1ValidationReport {
    valid: boolean;
    packageHash?: string;
    packageVersion?: string;
    manifest?: AnalysisPluginV1Package['manifest'];
    errors: string[];
    warnings: string[];
    dryRuns: AnalysisPluginV1DryRunResult[];
    compilation?: AnalysisPluginV1CompilationReport;
    replacement: {
        willReplace: boolean;
        installedVersion?: string;
    };
}

export interface InstalledAnalysisPluginV1Info {
    id: string;
    name: string;
    version: string;
    packageVersion: string;
    description?: string;
    category?: string;
    icon?: string;
    tags: string[];
    source: 'user';
    protocol: 'analysis-plugin/v1';
    resultMode: 'generic' | 'vue';
    installedAt: string;
    packageHash: string;
    params: AnalysisPluginParam[];
    scope: AnalysisPluginV1Package['manifest']['scope'];
    capabilities: AnalysisPluginV1Package['manifest']['capabilities'];
    deletable: true;
}

export interface InstallAnalysisPluginV1Request {
    sourcePath: string;
    expectedPackageHash: string;
}

export interface InstallAnalysisPluginV1Result {
    installed: boolean;
    plugin?: InstalledAnalysisPluginV1Info;
    report: AnalysisPluginV1ValidationReport;
}
