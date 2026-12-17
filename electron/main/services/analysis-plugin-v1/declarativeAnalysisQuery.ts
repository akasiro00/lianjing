import type { Knex } from 'knex';

import type { AnalysisPluginV1Package } from '../../../common/analysisPluginV1';
import { constrainAnalysisPluginV1Budget } from './analysisPluginV1Budgets';
import type { AnalysisPluginV1DatasetProvider } from './analysisPluginV1DatasetProvider';
import type {
    AnalysisPluginV1PackageRunResult,
    AnalysisPluginV1Selection,
} from './analysisPluginV1PackageRunner';
import { validateAnalysisPluginV1Selection } from './analysisPluginV1PackageRunner';
import type { CompiledAnalysisResultVue } from './resultVueCompiler';
import { getSchemaFields, getTableName } from '../data-schema/schemaFields';

type DeclarativeExecution = Extract<
    NonNullable<AnalysisPluginV1Package['manifest']['execution']>,
    { mode: 'declarative-query' }
>;
type DeclarativeQuery = DeclarativeExecution['query'];
type DeclarativeValue = DeclarativeQuery['where'][number]['value'];

interface DeclarativeQueryOptions {
    caseKnex: Knex;
    executionId: string;
    packageDefinition: AnalysisPluginV1Package;
    resultArtifact: CompiledAnalysisResultVue;
    selection: AnalysisPluginV1Selection;
    params: Record<string, unknown>;
    signal?: AbortSignal;
    onProgress?: (progress: { percent: number; message?: string }) => void;
    ignoreSelectionScope?: boolean;
}

const RESULT_TABLE = 'analysis_declarative_query_results';
const RESULT_FLUSH_SIZE = 5_000;
const RESULT_INSERT_BATCH_SIZE = 250;
const STALE_RESULT_AGE_MS = 24 * 60 * 60 * 1_000;
const resultTableReady = new WeakMap<Knex, Promise<void>>();

function assertNotAborted(signal?: AbortSignal): void {
    if (!signal?.aborted) return;
    throw signal.reason instanceof Error ? signal.reason : new Error('[CANCELLED] declarative query cancelled');
}

function resolveValue(value: DeclarativeValue, params: Record<string, unknown>): unknown {
    if (value && typeof value === 'object' && !Array.isArray(value) && 'param' in value) {
        return params[String(value.param)];
    }
    return value;
}

function comparisonOperator(op: string): '=' | '<>' | '>' | '>=' | '<' | '<=' {
    if (op === 'eq') return '=';
    if (op === 'ne') return '<>';
    if (op === 'gt') return '>';
    if (op === 'gte') return '>=';
    if (op === 'lt') return '<';
    return '<=';
}

function applyWhereFilter(
    query: Knex.QueryBuilder,
    filter: DeclarativeQuery['where'][number],
    params: Record<string, unknown>,
): void {
    const value = resolveValue(filter.value, params);
    if (filter.op === 'in') {
        if (!Array.isArray(value)) throw new Error(`Declarative in filter requires an array: ${filter.field}`);
        query.whereIn(filter.field, value as Array<string | number | boolean | null>);
        return;
    }
    if (filter.op === 'between') {
        if (!Array.isArray(value) || value.length !== 2) throw new Error(`Declarative between filter requires two values: ${filter.field}`);
        query.whereBetween(filter.field, value as [string | number, string | number]);
        return;
    }
    if (filter.op === 'contains') {
        if (typeof value !== 'string') throw new Error(`Declarative contains filter requires text: ${filter.field}`);
        query.whereLike(filter.field, `%${value}%`);
        return;
    }
    if (Array.isArray(value) || (value !== null && typeof value === 'object')) {
        throw new Error(`Declarative comparison filter requires a scalar: ${filter.field}`);
    }
    query.where(filter.field, comparisonOperator(filter.op), value as string | number | boolean | null);
}

function applyHavingFilter(
    query: Knex.QueryBuilder,
    filter: DeclarativeQuery['having'][number],
    params: Record<string, unknown>,
): void {
    const value = resolveValue(filter.value, params);
    if (Array.isArray(value) || (value !== null && typeof value === 'object')) {
        throw new Error(`Declarative having filter requires a scalar: ${filter.key}`);
    }
    query.having(filter.key, comparisonOperator(filter.op), value as string | number | boolean | null);
}

async function applySelectionScope(
    query: Knex.QueryBuilder,
    options: DeclarativeQueryOptions,
    tableName: string,
    dataType: string,
    availableFields: Set<string>,
): Promise<void> {
    if (options.ignoreSelectionScope || options.packageDefinition.manifest.scope.allowGlobal) return;
    const profileIds = Array.from(new Set(options.selection.subjects
        .map(subject => Number(subject.id))
        .filter(id => Number.isSafeInteger(id) && id > 0)));
    const bankCards = Array.from(new Set(options.selection.bankCards.map(value => String(value || '').trim()).filter(Boolean)));
    const canUseProfileLinks = profileIds.length > 0
        && await options.caseKnex.schema.hasTable('profile_data_links');
    const identityFields = dataType === 'bank'
        ? ['card_number', 'account'].filter(field => availableFields.has(field))
        : [];
    query.where((builder) => {
        let hasScope = false;
        if (canUseProfileLinks) {
            const linkedRows = options.caseKnex('profile_data_links')
                .select('source_id')
                .whereIn('profile_id', profileIds)
                .andWhere('source_table', tableName);
            builder.whereIn('id', linkedRows);
            hasScope = true;
        }
        if (bankCards.length > 0 && identityFields.length > 0) {
            identityFields.forEach((field, index) => {
                const method = hasScope || index > 0 ? 'orWhereIn' : 'whereIn';
                (builder as any)[method](field, bankCards);
            });
            hasScope = true;
        }
        if (!hasScope) builder.whereIn('id', []);
    });
}

async function buildQueries(
    options: DeclarativeQueryOptions,
    plan: DeclarativeQuery,
): Promise<{ resultQuery: Knex.QueryBuilder; sourceQuery: Knex.QueryBuilder }> {
    const capability = options.packageDefinition.manifest.capabilities.data[plan.dataType];
    if (!capability) throw new Error(`Unsupported declarative data type: ${plan.dataType}`);
    const tableName = await getTableName(plan.dataType);
    const configured = await getSchemaFields(plan.dataType);
    const configuredFields = new Set([...configured.map(field => field.key), 'id', 'row_hash', 'created_at', 'updated_at', 'extra_data']);
    const columnInfo = await options.caseKnex(tableName).columnInfo();
    const availableFields = new Set(Object.keys(columnInfo));
    const declaredFields = new Set([...capability.requiredFields, ...capability.optionalFields]);
    for (const field of declaredFields) {
        if (!configuredFields.has(field)) throw new Error(`Declarative field is not configured: ${plan.dataType}.${field}`);
    }
    const requiredFields = new Set([
        ...plan.columns.flatMap(column => column.field ? [column.field] : []),
        ...plan.where.map(filter => filter.field),
    ]);
    for (const field of requiredFields) {
        if (!declaredFields.has(field)) throw new Error(`Declarative field is not authorized: ${plan.dataType}.${field}`);
        if (!availableFields.has(field)) throw new Error(`Declarative field is unavailable: ${plan.dataType}.${field}`);
    }

    const sourceQuery = options.caseKnex(tableName);
    await applySelectionScope(sourceQuery, options, tableName, plan.dataType, availableFields);
    plan.where.forEach(filter => applyWhereFilter(sourceQuery, filter, options.params));
    const resultQuery = sourceQuery.clone();
    const dimensions = plan.columns.filter(column => column.kind === 'field');
    const aggregates = plan.columns.filter(column => column.kind === 'aggregate');
    dimensions.forEach(column => resultQuery.select({ [column.key]: column.field }));
    aggregates.forEach((column) => {
        const field = column.field || '*';
        if (column.aggregate === 'count') resultQuery.count({ [column.key]: field });
        else if (column.aggregate === 'sum') resultQuery.sum({ [column.key]: field });
        else if (column.aggregate === 'avg') resultQuery.avg({ [column.key]: field });
        else if (column.aggregate === 'min') resultQuery.min({ [column.key]: field });
        else resultQuery.max({ [column.key]: field });
    });
    if (aggregates.length > 0 && dimensions.length > 0) resultQuery.groupBy(dimensions.map(column => column.field));
    plan.having.forEach(filter => applyHavingFilter(resultQuery, filter, options.params));
    plan.orderBy.forEach(sort => resultQuery.orderBy(sort.key, sort.direction));
    if (plan.orderBy.length === 0) resultQuery.orderBy(plan.columns[0].key, 'asc');
    return { resultQuery, sourceQuery };
}

async function ensureResultTable(caseKnex: Knex): Promise<void> {
    let pending = resultTableReady.get(caseKnex);
    if (!pending) {
        pending = (async () => {
            if (!await caseKnex.schema.hasTable(RESULT_TABLE)) {
                await caseKnex.schema.createTable(RESULT_TABLE, table => {
                    table.increments('id');
                    table.string('execution_id', 100).notNullable();
                    table.integer('position').notNullable();
                    table.text('row_json').notNullable();
                    table.bigInteger('created_at').notNullable();
                    table.index(['execution_id', 'position'], 'idx_declarative_query_result_page');
                });
            }
            await caseKnex(RESULT_TABLE).where('created_at', '<', Date.now() - STALE_RESULT_AGE_MS).delete();
        })().catch((error) => {
            resultTableReady.delete(caseKnex);
            throw error;
        });
        resultTableReady.set(caseKnex, pending);
    }
    await pending;
}

function scalarValue(value: unknown): string | number | boolean | null {
    if (value === null || value === undefined) return null;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
    if (typeof value === 'bigint') return value <= Number.MAX_SAFE_INTEGER ? Number(value) : value.toString();
    return String(value);
}

function encodeCursor(position: number): string {
    return Buffer.from(JSON.stringify({ position }), 'utf8').toString('base64url');
}

function decodeCursor(value: string | null): number {
    if (!value) return 0;
    try {
        const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as { position?: unknown };
        if (!Number.isInteger(parsed.position) || Number(parsed.position) < 0) throw new Error('position is invalid');
        return Number(parsed.position);
    } catch (error) {
        throw new Error(`Invalid declarative result cursor: ${error instanceof Error ? error.message : String(error)}`);
    }
}

export async function runDeclarativeAnalysisPluginV1Query(
    options: DeclarativeQueryOptions,
): Promise<AnalysisPluginV1PackageRunResult> {
    const startedAt = Date.now();
    assertNotAborted(options.signal);
    validateAnalysisPluginV1Selection(options.packageDefinition, options.selection);
    const execution = options.packageDefinition.manifest.execution;
    if (execution?.mode !== 'declarative-query') throw new Error('Declarative query plan is unavailable');
    const budget = constrainAnalysisPluginV1Budget(options.packageDefinition.manifest.budget);
    if (budget.maxQueries < 3) throw new Error('Declarative query requires maxQueries >= 3');
    await ensureResultTable(options.caseKnex);
    const cleanup = async () => {
        await options.caseKnex(RESULT_TABLE).where('execution_id', options.executionId).delete();
    };
    await cleanup();

    try {
        options.onProgress?.({ percent: 5, message: '正在执行声明式数据库查询' });
        const { resultQuery, sourceQuery } = await buildQueries(options, execution.query);
        const sourceCountResult = await sourceQuery.clone().count<{ count: number | string }>({ count: '*' }).first();
        if (Date.now() - startedAt > budget.maxDurationMs) throw new Error('Declarative query exceeded maxDurationMs');
        const rowsRead = Number(sourceCountResult?.count || 0);
        if (rowsRead > budget.maxRowsRead) {
            throw new Error(`Declarative query rows ${rowsRead} exceed maxRowsRead ${budget.maxRowsRead}`);
        }
        const countResult = await options.caseKnex
            .from(resultQuery.clone().clearOrder().as('declarative_result'))
            .count<{ count: number | string }>({ count: '*' })
            .first();
        if (Date.now() - startedAt > budget.maxDurationMs) throw new Error('Declarative query exceeded maxDurationMs');
        const matchedCount = Number(countResult?.count || 0);
        const materializedCount = Math.min(matchedCount, budget.maxResultRows);
        const pendingRows: Array<{ execution_id: string; position: number; row_json: string; created_at: number }> = [];
        const createdAt = Date.now();
        let position = 0;
        let tempStorageBytes = 0;
        const flush = async () => {
            if (!pendingRows.length) return;
            const rows = pendingRows.splice(0, pendingRows.length);
            await options.caseKnex.batchInsert(RESULT_TABLE, rows, RESULT_INSERT_BATCH_SIZE);
        };
        const stream = resultQuery.clone().limit(materializedCount).stream();
        for await (const sourceRow of stream) {
            assertNotAborted(options.signal);
            position += 1;
            const resultRow = Object.fromEntries(execution.query.columns.map(column => [
                column.key,
                scalarValue((sourceRow as Record<string, unknown>)[column.key]),
            ]));
            const rowJson = JSON.stringify(resultRow);
            tempStorageBytes += Buffer.byteLength(rowJson, 'utf8');
            if (tempStorageBytes > budget.maxTempStorageMb * 1024 * 1024) {
                throw new Error('Declarative query exceeded maxTempStorageMb');
            }
            pendingRows.push({
                execution_id: options.executionId,
                position,
                row_json: rowJson,
                created_at: createdAt,
            });
            if (pendingRows.length >= RESULT_FLUSH_SIZE) await flush();
            if (Date.now() - startedAt > budget.maxDurationMs) throw new Error('Declarative query exceeded maxDurationMs');
        }
        await flush();
        assertNotAborted(options.signal);

        const datasetId = `query:${options.executionId}:${execution.query.dataset.name}`;
        const provider: AnalysisPluginV1DatasetProvider = {
            definition: {
                name: execution.query.dataset.name,
                label: execution.query.dataset.label,
                columns: execution.query.columns.map(column => ({ key: column.key, label: column.label, type: column.type })),
            },
            getPage: async (cursorValue, limit) => {
                assertNotAborted(options.signal);
                const lastPosition = decodeCursor(cursorValue);
                const stored = await options.caseKnex(RESULT_TABLE)
                    .select('position', 'row_json')
                    .where('execution_id', options.executionId)
                    .andWhere('position', '>', lastPosition)
                    .orderBy('position', 'asc')
                    .limit(limit + 1) as Array<{ position: number; row_json: string }>;
                const hasNextPage = stored.length > limit;
                const pageRows = stored.slice(0, limit);
                const last = pageRows[pageRows.length - 1];
                return {
                    rows: pageRows.map(item => JSON.parse(item.row_json) as Record<string, string | number | boolean | null>),
                    nextCursor: hasNextPage && last ? encodeCursor(last.position) : null,
                };
            },
        };
        options.onProgress?.({ percent: 100, message: '声明式数据库查询完成' });
        return {
            result: {
                summary: {
                    matchedCount,
                    materializedCount,
                    truncated: matchedCount > materializedCount,
                    executionMode: 'declarative-sql-materialized',
                },
                datasets: [{ datasetId, name: execution.query.dataset.name, label: execution.query.dataset.label }],
            },
            usage: {
                queries: 3,
                rowsRead,
                resultRows: materializedCount,
                tempStorageBytes,
                datasetsCreated: 1,
                durationMs: Date.now() - startedAt,
            },
            temporaryDatasets: {},
            datasetProviders: { [datasetId]: provider },
            resultArtifact: options.resultArtifact,
            cleanup,
        };
    } catch (error) {
        await cleanup();
        throw error;
    }
}
