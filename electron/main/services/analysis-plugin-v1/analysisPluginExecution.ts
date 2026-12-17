import { z } from 'zod';

import { executeQuickJsPrototype } from './quickJsPrototypeEngine';

const KEY_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;
const MAX_DATA_PAGE_SIZE = 1_000;
const MAX_OUTPUT_PAGE_SIZE = 1_000;
const MAX_DATASETS = 32;

const keySchema = z.string().regex(KEY_PATTERN);
const jsonScalarSchema = z.union([z.string(), z.number().finite(), z.boolean(), z.null()]);

const simpleFilterSchema = z.object({
    field: keySchema,
    op: z.enum(['eq', 'ne', 'gt', 'gte', 'lt', 'lte']),
    value: jsonScalarSchema,
}).strict();

const dataFilterSchema = z.discriminatedUnion('op', [
    simpleFilterSchema,
    z.object({
        field: keySchema,
        op: z.literal('in'),
        value: z.array(jsonScalarSchema).min(1).max(500),
    }).strict(),
    z.object({
        field: keySchema,
        op: z.literal('contains'),
        value: z.string().max(1_000),
    }).strict(),
    z.object({
        field: keySchema,
        op: z.literal('between'),
        value: z.tuple([jsonScalarSchema, jsonScalarSchema]),
    }).strict(),
]);

const dataQuerySchema = z.object({
    dataType: keySchema,
    fields: z.array(keySchema).min(1).max(256),
    where: z.array(dataFilterSchema).max(32).optional(),
    sort: z.array(z.object({
        field: keySchema,
        direction: z.enum(['asc', 'desc']),
    }).strict()).max(8).optional(),
    cursor: z.string().min(1).max(4_096).nullable(),
    limit: z.number().int().min(1).max(MAX_DATA_PAGE_SIZE),
}).strict();

const dataPageSchema = z.object({
    rows: z.array(z.record(keySchema, jsonScalarSchema)).max(MAX_DATA_PAGE_SIZE),
    nextCursor: z.string().min(1).max(4_096).nullable().optional(),
}).strict();

const outputColumnSchema = z.object({
    key: keySchema,
    label: z.string().trim().min(1).max(100),
    type: z.enum(['text', 'number', 'currency', 'date', 'datetime', 'percent', 'boolean']),
}).strict();

const outputDefinitionSchema = z.object({
    name: keySchema,
    label: z.string().trim().min(1).max(100),
    columns: z.array(outputColumnSchema).min(1).max(128),
}).strict();

const outputCreateResponseSchema = z.object({
    datasetId: z.string().min(1).max(256),
}).strict();

const outputAppendSchema = z.object({
    datasetId: z.string().min(1).max(256),
    rows: z.array(z.record(keySchema, jsonScalarSchema)).min(1).max(MAX_OUTPUT_PAGE_SIZE),
}).strict();

const outputAppendResponseSchema = z.object({
    appended: z.number().int().nonnegative(),
}).strict();

const progressReportSchema = z.object({
    percent: z.number().finite().min(0).max(100),
    message: z.string().max(200).optional(),
}).strict();

const emptyRequestSchema = z.object({}).strict();

const datasetReferenceSchema = z.object({
    datasetId: z.string().min(1).max(256),
    name: keySchema,
    label: z.string().trim().min(1).max(100),
}).strict();

const executionResultSchema = z.object({
    summary: z.record(z.string().max(128), z.unknown()).refine(
        summary => Object.keys(summary).length <= 256,
        'Result summary cannot contain more than 256 properties',
    ),
    datasets: z.array(datasetReferenceSchema).max(MAX_DATASETS),
}).strict().superRefine((result, ctx) => {
    const ids = new Set<string>();
    result.datasets.forEach((dataset, index) => {
        if (ids.has(dataset.datasetId)) {
            ctx.addIssue({
                code: 'custom',
                path: ['datasets', index, 'datasetId'],
                message: `Duplicate dataset reference: ${dataset.datasetId}`,
            });
        }
        ids.add(dataset.datasetId);
    });
});

export type AnalysisPluginDataQuery = z.infer<typeof dataQuerySchema>;
export type AnalysisPluginDataPage = z.infer<typeof dataPageSchema>;
export type AnalysisPluginOutputDefinition = z.infer<typeof outputDefinitionSchema>;
export type AnalysisPluginOutputAppendRequest = z.infer<typeof outputAppendSchema>;
export type AnalysisPluginProgressReport = z.infer<typeof progressReportSchema>;
export type AnalysisPluginExecutionResult = z.infer<typeof executionResultSchema>;

export interface AnalysisPluginDataCapability {
    requiredFields: string[];
    optionalFields: string[];
}

export interface AnalysisPluginExecutionBudget {
    maxDurationMs: number;
    maxQueries: number;
    maxRowsRead: number;
    maxResultRows: number;
    maxMemoryMb: number;
    maxTempStorageMb: number;
}

export interface AnalysisPluginHostCallContext {
    signal: AbortSignal;
}

export interface AnalysisPluginExecutionOptions {
    capabilities: Record<string, AnalysisPluginDataCapability>;
    budget: AnalysisPluginExecutionBudget;
    data: {
        queryPage: (
            request: AnalysisPluginDataQuery,
            context: AnalysisPluginHostCallContext,
        ) => Promise<AnalysisPluginDataPage>;
    };
    output: {
        createDataset: (
            definition: AnalysisPluginOutputDefinition,
            context: AnalysisPluginHostCallContext,
        ) => Promise<{ datasetId: string }>;
        appendPage: (
            request: AnalysisPluginOutputAppendRequest,
            context: AnalysisPluginHostCallContext,
        ) => Promise<{ appended: number }>;
        discard?: () => Promise<void>;
    };
    progress?: {
        report?: (
            progress: AnalysisPluginProgressReport,
            context: AnalysisPluginHostCallContext,
        ) => Promise<void>;
        isCancelled?: (context: AnalysisPluginHostCallContext) => Promise<boolean>;
    };
    signal?: AbortSignal;
}

export interface AnalysisPluginExecutionUsage {
    queries: number;
    rowsRead: number;
    resultRows: number;
    tempStorageBytes: number;
    datasetsCreated: number;
    durationMs: number;
}

export interface AnalysisPluginExecutionResponse {
    result: AnalysisPluginExecutionResult;
    usage: AnalysisPluginExecutionUsage;
}

interface CreatedDataset {
    reference: z.infer<typeof datasetReferenceSchema>;
    columns: Set<string>;
    rowCount: number;
}

const SDK_BOOTSTRAP = `
    (function () {
        const bridge = globalThis.host;
        const sdk = Object.freeze({
            data: Object.freeze({ queryPage: bridge.dataQueryPage }),
            output: Object.freeze({
                createDataset: bridge.outputCreateDataset,
                appendPage: bridge.outputAppendPage
            }),
            progress: Object.freeze({
                report: bridge.progressReport,
                isCancelled: function () { return bridge.progressIsCancelled({}); }
            })
        });
        Object.defineProperty(globalThis, 'sdk', {
            value: sdk,
            writable: false,
            configurable: false,
            enumerable: true
        });
        delete globalThis.host;
    })();
`;

function assertPositiveBudget(budget: AnalysisPluginExecutionBudget): void {
    for (const [name, value] of Object.entries(budget)) {
        if (!Number.isFinite(value) || value <= 0) {
            throw new Error(`Execution budget ${name} must be greater than zero`);
        }
    }
}

function byteLength(value: unknown): number {
    return Buffer.byteLength(JSON.stringify(value), 'utf8');
}

function uniqueValues(values: string[], label: string): void {
    if (new Set(values).size !== values.length) {
        throw new Error(`${label} contains duplicate values`);
    }
}

function querySignature(request: AnalysisPluginDataQuery): string {
    return JSON.stringify({
        dataType: request.dataType,
        fields: request.fields,
        where: request.where || [],
        sort: request.sort || [],
        limit: request.limit,
    });
}

export async function executeAnalysisPluginV1(
    source: string,
    input: unknown,
    options: AnalysisPluginExecutionOptions,
): Promise<AnalysisPluginExecutionResponse> {
    assertPositiveBudget(options.budget);
    const startedAt = Date.now();
    const usage: AnalysisPluginExecutionUsage = {
        queries: 0,
        rowsRead: 0,
        resultRows: 0,
        tempStorageBytes: 0,
        datasetsCreated: 0,
        durationMs: 0,
    };
    const issuedCursors = new Map<string, string>();
    const datasetsById = new Map<string, CreatedDataset>();
    const datasetNames = new Set<string>();
    let lastProgress = 0;

    const executionController = new AbortController();
    const abortFromCaller = () => executionController.abort(options.signal?.reason);
    if (options.signal?.aborted) {
        abortFromCaller();
    } else {
        options.signal?.addEventListener('abort', abortFromCaller, { once: true });
    }
    // Abort host I/O slightly before QuickJS's own deadline timer so an in-flight
    // database/write operation receives cancellation before the VM is interrupted.
    const deadlineTimer = setTimeout(() => {
        executionController.abort(new Error('Analysis plugin execution deadline exceeded'));
    }, Math.max(1, options.budget.maxDurationMs - 10));
    const hostCallContext: AnalysisPluginHostCallContext = {
        signal: executionController.signal,
    };

    const isSignalCancelled = () => options.signal?.aborted === true;
    const assertSignalNotCancelled = () => {
        if (options.signal?.aborted) {
            throw new Error('[CANCELLED] analysis plugin execution was cancelled');
        }
        if (executionController.signal.aborted) {
            throw new Error('[BUDGET_TIME] analysis plugin execution deadline exceeded');
        }
    };
    const assertNotCancelled = async () => {
        assertSignalNotCancelled();
        if ((await options.progress?.isCancelled?.(hostCallContext)) === true) {
            throw new Error('[CANCELLED] analysis plugin execution was cancelled by the host');
        }
    };
    const assertTempStorageBudget = (additionalBytes: number) => {
        if (usage.tempStorageBytes + additionalBytes > options.budget.maxTempStorageMb * 1024 * 1024) {
            throw new Error('[BUDGET_TEMP_STORAGE] temporary-storage budget exceeded');
        }
    };

    try {
        assertSignalNotCancelled();
        const rawResult = await executeQuickJsPrototype(source, input, {
            timeoutMs: options.budget.maxDurationMs,
            memoryLimitBytes: options.budget.maxMemoryMb * 1024 * 1024,
            guestBootstrapSource: SDK_BOOTSTRAP,
            isCancelled: isSignalCancelled,
            hostFunctions: {
            dataQueryPage: async (value) => {
                await assertNotCancelled();
                const request = dataQuerySchema.parse(value);
                uniqueValues(request.fields, 'data query fields');

                const capability = options.capabilities[request.dataType];
                if (!capability) {
                    throw new Error(`Undeclared data type: ${request.dataType}`);
                }
                const allowedFields = new Set([
                    ...capability.requiredFields,
                    ...capability.optionalFields,
                ]);
                const referencedFields = [
                    ...request.fields,
                    ...(request.where || []).map(filter => filter.field),
                    ...(request.sort || []).map(sort => sort.field),
                ];
                for (const field of referencedFields) {
                    if (!allowedFields.has(field)) {
                        throw new Error(`Undeclared field for ${request.dataType}: ${field}`);
                    }
                }

                const signature = querySignature(request);
                if (request.cursor) {
                    if (issuedCursors.get(request.cursor) !== signature) {
                        throw new Error('Invalid or forged data query cursor');
                    }
                    issuedCursors.delete(request.cursor);
                }
                if (usage.queries + 1 > options.budget.maxQueries) {
                    throw new Error('[BUDGET_QUERY] query budget exceeded');
                }
                usage.queries += 1;

                const page = dataPageSchema.parse(
                    await options.data.queryPage(request, hostCallContext),
                );
                if (page.rows.length > request.limit) {
                    throw new Error('Data SDK returned more rows than the requested page limit');
                }
                const selectedFields = new Set(request.fields);
                page.rows.forEach((row) => {
                    for (const field of Object.keys(row)) {
                        if (!selectedFields.has(field)) {
                            throw new Error(`Data SDK returned unrequested field: ${field}`);
                        }
                    }
                });
                if (usage.rowsRead + page.rows.length > options.budget.maxRowsRead) {
                    throw new Error('[BUDGET_ROWS_READ] rows-read budget exceeded');
                }
                usage.rowsRead += page.rows.length;

                if (page.nextCursor) {
                    const existingSignature = issuedCursors.get(page.nextCursor);
                    if (existingSignature && existingSignature !== signature) {
                        throw new Error('Data SDK returned a cursor already bound to another query');
                    }
                    issuedCursors.set(page.nextCursor, signature);
                }
                return {
                    rows: page.rows,
                    nextCursor: page.nextCursor ?? null,
                };
            },
            outputCreateDataset: async (value) => {
                await assertNotCancelled();
                const definition = outputDefinitionSchema.parse(value);
                const columnKeys = definition.columns.map(column => column.key);
                uniqueValues(columnKeys, 'output dataset columns');
                if (datasetNames.has(definition.name)) {
                    throw new Error(`Output dataset name already exists: ${definition.name}`);
                }
                if (datasetsById.size >= MAX_DATASETS) {
                    throw new Error(`Output dataset count cannot exceed ${MAX_DATASETS}`);
                }
                const definitionBytes = byteLength(definition);
                assertTempStorageBudget(definitionBytes);

                const response = outputCreateResponseSchema.parse(
                    await options.output.createDataset(definition, hostCallContext),
                );
                if (datasetsById.has(response.datasetId)) {
                    throw new Error(`Output SDK returned a duplicate datasetId: ${response.datasetId}`);
                }
                const reference = {
                    datasetId: response.datasetId,
                    name: definition.name,
                    label: definition.label,
                };
                datasetsById.set(response.datasetId, {
                    reference,
                    columns: new Set(columnKeys),
                    rowCount: 0,
                });
                datasetNames.add(definition.name);
                usage.datasetsCreated += 1;
                usage.tempStorageBytes += definitionBytes;
                return reference;
            },
            outputAppendPage: async (value) => {
                await assertNotCancelled();
                const request = outputAppendSchema.parse(value);
                const dataset = datasetsById.get(request.datasetId);
                if (!dataset) {
                    throw new Error(`Unknown execution dataset: ${request.datasetId}`);
                }
                request.rows.forEach((row) => {
                    for (const field of Object.keys(row)) {
                        if (!dataset.columns.has(field)) {
                            throw new Error(`Output row contains undeclared column: ${field}`);
                        }
                    }
                });
                if (usage.resultRows + request.rows.length > options.budget.maxResultRows) {
                    throw new Error('[BUDGET_RESULT_ROWS] result-row budget exceeded');
                }
                const pageBytes = byteLength(request.rows);
                assertTempStorageBudget(pageBytes);

                const response = outputAppendResponseSchema.parse(
                    await options.output.appendPage(request, hostCallContext),
                );
                if (response.appended !== request.rows.length) {
                    throw new Error('Output SDK appended row count does not match the requested page');
                }
                usage.resultRows += request.rows.length;
                usage.tempStorageBytes += pageBytes;
                dataset.rowCount += request.rows.length;
                return {
                    appended: response.appended,
                    totalRows: dataset.rowCount,
                };
            },
            progressReport: async (value) => {
                await assertNotCancelled();
                const progress = progressReportSchema.parse(value);
                if (progress.percent < lastProgress) {
                    throw new Error('Progress percent cannot move backwards');
                }
                lastProgress = progress.percent;
                await options.progress?.report?.(progress, hostCallContext);
                return { accepted: true };
            },
            progressIsCancelled: async (value) => {
                emptyRequestSchema.parse(value);
                if (isSignalCancelled()) {
                    return true;
                }
                return (await options.progress?.isCancelled?.(hostCallContext)) === true;
            },
            },
        });

        const result = executionResultSchema.parse(rawResult);
        result.datasets.forEach((reference) => {
            const created = datasetsById.get(reference.datasetId)?.reference;
            if (!created
                || created.name !== reference.name
                || created.label !== reference.label) {
                throw new Error(`Invalid dataset reference in algorithm result: ${reference.datasetId}`);
            }
        });

        usage.durationMs = Date.now() - startedAt;
        return { result, usage };
    } catch (error) {
        await options.output.discard?.();
        throw error;
    } finally {
        clearTimeout(deadlineTimer);
        options.signal?.removeEventListener('abort', abortFromCaller);
    }
}
