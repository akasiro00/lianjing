/**
 * @file schemas.ts
 * @description 定义应用通用的 Zod 数据校验 Schema，包括案件、档案、数据导入和插件运行的参数校验规则。
 */

import { z } from 'zod';

// --- 通用工具 ---
const JsonStringSchema = z.string().superRefine((val, ctx) => {
    try {
        JSON.parse(val);
    } catch {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Invalid JSON string",
        });
    }
}).optional().or(z.object({}).passthrough()); // 如果内部传递了预解析对象，则允许

export const ImportColumnSplitSchema = z.object({
    sourceHeader: z.string().trim().min(1).max(120),
    mode: z.enum(['digits', 'chinese_boundary', 'delimiter', 'fixed_length']),
    firstTargetField: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
    secondTargetField: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
    delimiter: z.string().min(1).max(32).optional(),
    length: z.number().int().min(1).max(10000).optional(),
    fixedSide: z.enum(['left', 'right']).optional(),
}).strict().superRefine((rule, ctx) => {
    if (rule.firstTargetField === rule.secondTargetField) {
        ctx.addIssue({ code: 'custom', path: ['secondTargetField'], message: '两个拆分结果不能映射到同一字段' });
    }
    if (rule.mode === 'delimiter' && !rule.delimiter) {
        ctx.addIssue({ code: 'custom', path: ['delimiter'], message: '分隔符拆分必须填写分隔符' });
    }
    if (rule.mode === 'fixed_length' && !rule.length) {
        ctx.addIssue({ code: 'custom', path: ['length'], message: '固定长度拆分必须填写长度' });
    }
});

export const ImportColumnSplitsSchema = z.array(ImportColumnSplitSchema).max(32).superRefine((rules, ctx) => {
    const seenHeaders = new Set<string>();
    rules.forEach((rule, index) => {
        if (seenHeaders.has(rule.sourceHeader)) {
            ctx.addIssue({
                code: 'custom',
                path: [index, 'sourceHeader'],
                message: '同一原始列只能配置一条拆分规则',
            });
        }
        seenHeaders.add(rule.sourceHeader);
    });
});

export const ImportDebitCreditMappingsSchema = z.record(
    z.string().min(1).max(120),
    z.union([
        z.enum(['inflow', 'outflow']),
        z.object({
            direction: z.enum(['inflow', 'outflow']),
            order: z.number().int().min(1).max(9999),
        }).strict(),
    ]),
).superRefine((mappings, ctx) => {
    if (Object.keys(mappings).length > 128) {
        ctx.addIssue({ code: 'custom', message: '借贷方向手动映射不能超过 128 项' });
    }
    const normalizedValues = new Set<string>();
    for (const sourceValue of Object.keys(mappings)) {
        const normalized = sourceValue.trim();
        if (!normalized) {
            ctx.addIssue({ code: 'custom', path: [sourceValue], message: '借贷方向原始值不能为空' });
        } else if (normalizedValues.has(normalized)) {
            ctx.addIssue({ code: 'custom', path: [sourceValue], message: '借贷方向原始值去除空格后不能重复' });
        }
        normalizedValues.add(normalized);
    }
});

// --- 案件相关 Schema ---
export const CreateCaseSchema = z.object({
    case_name: z.string().min(1, '案件名称不能为空'),
    case_status: z.string().default('初核'),
    password: z.string().optional().nullable(),
    description: z.string().optional().nullable(),
    case_start_time: z.string().optional(),
    created_time: z.string().optional()
});

export const ImportCaseSchema = z.object({
    filePath: z.string().min(1, '文件路径不能为空'),
    password: z.string().optional()
});

// --- 档案相关 Schema ---
export const ProfileSchema = z.object({
    entity_type: z.enum(['person', 'company', 'other']).default('person'),
    name: z.string().optional().nullable(),
    id_card: z.string().optional().nullable(),
    credit_code: z.string().optional().nullable(),
    phones: z.union([z.array(z.string()), z.string()]).optional(),
    accounts: z.union([z.array(z.string()), z.string()]).optional(),
    addresses: z.union([z.array(z.string()), z.string()]).optional(),
    extra_data: z.any().optional()
}).passthrough(); // 允许其他字段

export const ProfileCreatePayloadSchema = z.object({
    caseId: z.union([z.string(), z.number()]),
    data: ProfileSchema
});

// --- 数据导入相关 Schema ---
export const ImportDataSchema = z.object({
    caseId: z.union([z.string(), z.number()]),
    dataType: z.string().min(1),
    adapterId: z.string().regex(/^[a-z][a-z0-9_]{2,63}$/).optional(),
    sourceFile: z.string().optional(),
    data: z.array(z.any()).nullable().optional(),
    mapping: z.any().optional(),
    columnSplits: ImportColumnSplitsSchema.optional(),
    debitCreditMappings: ImportDebitCreditMappingsSchema.optional(),
    customValues: z.any().optional(),
    skipFileCheck: z.boolean().optional(),
    forceImport: z.boolean().optional(),
    sheetName: z.string().optional(),
    overwrite: z.boolean().optional()
});

export const ImportAdapterValidationRequestSchema = z.object({
    packagePath: z.string().min(1, '适配包路径不能为空'),
    sampleFilePath: z.string().min(1, '样本文件路径不能为空'),
    caseId: z.union([z.string(), z.number()]),
}).strict();

export const RemoveImportAdapterRequestSchema = z.object({
    adapterId: z.string().regex(/^[a-z][a-z0-9_]{2,63}$/),
}).strict();

export const ImportAdapterAiPromptRequestSchema = z.object({
    sampleFilePath: z.string().min(1, '样本文件路径不能为空'),
}).strict();

const ImportAdapterDefaultValueSchema = z.union([
    z.string().max(500),
    z.number().finite(),
    z.boolean(),
]);

export const DeriveImportAdapterRequestSchema = z.object({
    name: z.string().trim().min(1, '方案名称不能为空').max(100),
    sampleFilePath: z.string().min(1, '样本文件路径不能为空'),
    sheetName: z.string().max(200).optional(),
    caseId: z.union([z.string(), z.number()]),
    headers: z.array(z.string().trim().min(1).max(120)).min(2).max(256),
    mapping: z.record(
        z.string().min(1).max(128),
        z.union([
            z.string().min(1).max(120),
            z.array(z.string().min(1).max(120)).min(1).max(32),
        ]),
    ),
    columnSplits: ImportColumnSplitsSchema.optional(),
    debitCreditMappings: ImportDebitCreditMappingsSchema.optional(),
    customValues: z.record(z.string().min(1).max(120), ImportAdapterDefaultValueSchema).optional(),
    defaults: z.record(z.string().min(1).max(128), ImportAdapterDefaultValueSchema).optional(),
    baseAdapterId: z.string().regex(/^[a-z][a-z0-9_]{2,63}$/).optional(),
}).strict();

// --- 插件相关 Schema ---
export const RunPluginSchema = z.object({
    pluginId: z.string().min(1),
    caseId: z.string().or(z.number()),
    params: z.any().optional()
});

export const RunAnalysisSchema = z.object({
    caseId: z.union([z.string(), z.number()]),
    type: z.string().optional(), // 'batch' or 'single'
    params: z.any().optional()
});
