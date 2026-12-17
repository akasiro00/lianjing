import type { Knex } from 'knex';

import {
    resolveAnalysisPluginV1Params,
    type AnalysisPluginV1Package,
} from '../../../common/analysisPluginV1';
import { quoteSqlIdentifier } from '../data-schema/sqlIdentifier';
import type { AnalysisPluginV1DatasetProvider } from './analysisPluginV1DatasetProvider';
import {
    validateAnalysisPluginV1Selection,
    type AnalysisPluginV1PackageRunResult,
    type AnalysisPluginV1Selection,
} from './analysisPluginV1PackageRunner';
import type { CompiledAnalysisResultVue } from './resultVueCompiler';
import { resolveSystemBankSelectionValues } from './systemBankQueryScope';

interface CommonTransactionFeatureQueryOptions {
    caseKnex: Knex;
    executionId: string;
    packageDefinition: AnalysisPluginV1Package;
    resultArtifact: CompiledAnalysisResultVue;
    selection: AnalysisPluginV1Selection;
    params?: Record<string, unknown>;
    signal?: AbortSignal;
}

interface CommonFeatureCursor {
    commonValue: string;
    cardNumber: string;
}

const RESULT_TABLE = 'analysis_common_transaction_feature_results';
const MAX_RESULT_ROWS = 100_000;
const MAX_DRILLDOWN_IDS = 200;
const STALE_RESULT_AGE_MS = 24 * 60 * 60 * 1_000;

const RESULT_COLUMNS = [
    { key: 'group_index', label: '序号', type: 'number' },
    { key: 'common_value', label: '共同交易对象', type: 'text' },
    { key: 'subject_name', label: '本方名称', type: 'text' },
    { key: 'card_number', label: '本方卡号', type: 'text' },
    { key: 'transaction_count', label: '交易次数', type: 'number' },
    { key: 'total_amount', label: '交易金额', type: 'currency' },
] as const;

const resultTableReady = new WeakMap<Knex, Promise<void>>();

function assertNotAborted(signal?: AbortSignal): void {
    if (!signal?.aborted) return;
    throw signal.reason instanceof Error ? signal.reason : new Error('Analysis execution cancelled');
}

function encodeCursor(cursor: CommonFeatureCursor): string {
    return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(value: string | null): CommonFeatureCursor | null {
    if (!value) return null;
    try {
        const cursor = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Partial<CommonFeatureCursor>;
        if (typeof cursor.commonValue !== 'string' || cursor.commonValue.length > 2_000
            || typeof cursor.cardNumber !== 'string' || cursor.cardNumber.length > 2_000) {
            throw new Error('invalid common-feature cursor');
        }
        return cursor as CommonFeatureCursor;
    } catch (error) {
        throw new Error(`Invalid common-feature result cursor: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function normalizedTextExpression(fields: string[], availableFields: Set<string>): string {
    const expressions = fields
        .filter(field => availableFields.has(field))
        .map(field => `NULLIF(TRIM(CAST(${quoteSqlIdentifier(field)} AS TEXT)), '')`);
    return expressions.length > 0 ? `COALESCE(${expressions.join(', ')}, '')` : `''`;
}

function applyCommonFeatureSelectionScope(
    query: Knex.QueryBuilder,
    caseKnex: Knex,
    selection: AnalysisPluginV1Selection,
    cardExpression: string,
    hasProfileLinks: boolean,
): void {
    const { bankCards, profileIds } = resolveSystemBankSelectionValues(selection);
    query.where((builder) => {
        let hasCondition = false;
        if (bankCards.length > 0) {
            builder.whereRaw(
                `${cardExpression} IN (${bankCards.map(() => '?').join(', ')})`,
                bankCards,
            );
            hasCondition = true;
        }
        if (hasProfileLinks && profileIds.length > 0) {
            const linkedRows = caseKnex('profile_data_links')
                .select('source_id')
                .where('source_table', 'bank_transactions')
                .whereIn('profile_id', profileIds);
            if (hasCondition) builder.orWhereIn('id', linkedRows);
            else builder.whereIn('id', linkedRows);
            hasCondition = true;
        }
        if (!hasCondition) builder.whereRaw('1 = 0');
    });
}

async function ensureResultTable(caseKnex: Knex): Promise<void> {
    let pending = resultTableReady.get(caseKnex);
    if (!pending) {
        pending = (async () => {
            if (!await caseKnex.schema.hasTable(RESULT_TABLE)) {
                await caseKnex.schema.createTable(RESULT_TABLE, table => {
                    table.increments('id');
                    table.string('execution_id', 100).notNullable();
                    table.integer('group_index').notNullable();
                    table.text('common_value').notNullable();
                    table.text('subject_name').notNullable();
                    table.text('card_number').notNullable();
                    table.integer('transaction_count').notNullable();
                    table.decimal('total_amount', 18, 2).notNullable();
                    table.text('row_ids').notNullable();
                    table.bigInteger('created_at').notNullable();
                    table.index(
                        ['execution_id', 'common_value', 'card_number'],
                        'idx_common_feature_result_page',
                    );
                });
            }
            await caseKnex(RESULT_TABLE)
                .where('created_at', '<', Date.now() - STALE_RESULT_AGE_MS)
                .delete();
        })().catch((error) => {
            resultTableReady.delete(caseKnex);
            throw error;
        });
        resultTableReady.set(caseKnex, pending);
    }
    await pending;
}

async function materializeResults(
    options: CommonTransactionFeatureQueryOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    minDegree: number,
): Promise<void> {
    const cardExpression = normalizedTextExpression(['card_number', 'account'], availableFields);
    const commonExpression = normalizedTextExpression(
        ['opponent_name', 'opponent_account', 'opponent_card_number'],
        availableFields,
    );
    const subjectExpression = normalizedTextExpression(['account_name', 'card_number', 'account'], availableFields);
    const amountExpression = availableFields.has('amount')
        ? `ABS(COALESCE(CAST(${quoteSqlIdentifier('amount')} AS REAL), 0))`
        : '0';

    const scopedQuery = options.caseKnex('bank_transactions');
    applyCommonFeatureSelectionScope(
        scopedQuery,
        options.caseKnex,
        options.selection,
        cardExpression,
        hasProfileLinks,
    );
    scopedQuery
        .select('id')
        .select(options.caseKnex.raw(`${cardExpression} AS card_number`))
        .select(options.caseKnex.raw(`${commonExpression} AS common_value`))
        .select(options.caseKnex.raw(`${subjectExpression} AS subject_name`))
        .select(options.caseKnex.raw(`${amountExpression} AS amount`))
        .andWhereRaw(`${cardExpression} <> ''`)
        .andWhereRaw(`${commonExpression} <> ''`);

    const scopedSql = scopedQuery.toSQL().toNative();
    const resultTable = quoteSqlIdentifier(RESULT_TABLE);
    const insertSql = `
        INSERT INTO ${resultTable} (
            execution_id, group_index, common_value, subject_name, card_number,
            transaction_count, total_amount, row_ids, created_at
        )
        WITH scoped AS (
            ${scopedSql.sql}
        ),
        grouped AS (
            SELECT
                common_value,
                card_number,
                COALESCE(NULLIF(MIN(subject_name), ''), card_number) AS subject_name,
                COUNT(*) AS transaction_count,
                ROUND(COALESCE(SUM(amount), 0), 2) AS total_amount,
                '' AS row_ids
            FROM scoped
            GROUP BY card_number, common_value
        ),
        eligible AS (
            SELECT common_value
            FROM grouped
            GROUP BY common_value
            HAVING COUNT(*) >= ?
        ),
        ranked_groups AS (
            SELECT
                DENSE_RANK() OVER (ORDER BY grouped.common_value) AS group_index,
                grouped.common_value,
                grouped.subject_name,
                grouped.card_number,
                grouped.transaction_count,
                grouped.total_amount,
                grouped.row_ids
            FROM grouped
            INNER JOIN eligible ON eligible.common_value = grouped.common_value
        )
        SELECT
            ?, group_index, common_value, subject_name, card_number,
            transaction_count, total_amount, row_ids, ?
        FROM ranked_groups
        ORDER BY common_value ASC, card_number ASC
        LIMIT ?
    `;
    await options.caseKnex.raw(insertSql, [
        ...scopedSql.bindings,
        minDegree,
        options.executionId,
        Date.now(),
        MAX_RESULT_ROWS + 1,
    ]);
}

export async function runSystemCommonTransactionFeatureQuery(
    options: CommonTransactionFeatureQueryOptions,
): Promise<AnalysisPluginV1PackageRunResult> {
    const startedAt = Date.now();
    assertNotAborted(options.signal);
    validateAnalysisPluginV1Selection(options.packageDefinition, options.selection);
    const paramsResult = resolveAnalysisPluginV1Params(
        options.packageDefinition.manifest.params,
        options.params || {},
    );
    if (!paramsResult.success) {
        throw new Error(`Invalid analysis plugin parameters: ${paramsResult.errors.join('; ')}`);
    }

    const columnInfo = await options.caseKnex('bank_transactions').columnInfo();
    const availableFields = new Set(Object.keys(columnInfo));
    const hasProfileLinks = await options.caseKnex.schema.hasTable('profile_data_links');
    const minDegree = Math.max(2, Math.floor(Number(paramsResult.values.minDegree || 2)));
    await ensureResultTable(options.caseKnex);
    const cleanupResults = async () => {
        await options.caseKnex(RESULT_TABLE)
            .where('execution_id', options.executionId)
            .delete();
    };
    await cleanupResults();
    const abortCleanup = () => {
        void cleanupResults();
    };
    const cleanup = async () => {
        options.signal?.removeEventListener('abort', abortCleanup);
        await cleanupResults();
    };
    options.signal?.addEventListener('abort', abortCleanup, { once: true });
    assertNotAborted(options.signal);

    const hasCard = availableFields.has('card_number') || availableFields.has('account');
    const hasCommon = ['opponent_name', 'opponent_account', 'opponent_card_number']
        .some(field => availableFields.has(field));
    try {
        if (hasCard && hasCommon) {
            await materializeResults(options, availableFields, hasProfileLinks, minDegree);
        }
        assertNotAborted(options.signal);
    } catch (error) {
        await cleanup();
        throw error;
    }

    let truncated = false;
    let summary: {
        resultRows?: number | string;
        groupCount?: number | string;
        transactionCount?: number | string;
    } | undefined;
    try {
        const materialized = await options.caseKnex(RESULT_TABLE)
            .where('execution_id', options.executionId)
            .count<{ count: number | string }>({ count: 'id' })
            .first();
        truncated = Number(materialized?.count || 0) > MAX_RESULT_ROWS;
        if (truncated) {
            const overflow = options.caseKnex(RESULT_TABLE)
                .select('id')
                .where('execution_id', options.executionId)
                .orderBy('common_value', 'asc')
                .orderBy('card_number', 'asc')
                .offset(MAX_RESULT_ROWS)
                .limit(1);
            await options.caseKnex(RESULT_TABLE).whereIn('id', overflow).delete();
        }

        summary = await options.caseKnex(RESULT_TABLE)
            .where('execution_id', options.executionId)
            .select(options.caseKnex.raw('COUNT(*) AS resultRows'))
            .select(options.caseKnex.raw('COALESCE(MAX(group_index), 0) AS groupCount'))
            .select(options.caseKnex.raw('COALESCE(SUM(transaction_count), 0) AS transactionCount'))
            .first() as unknown as typeof summary;
        assertNotAborted(options.signal);
    } catch (error) {
        await cleanup();
        throw error;
    }
    const resultRows = Number(summary?.resultRows || 0);
    const groupCount = Number(summary?.groupCount || 0);
    const transactionCount = Number(summary?.transactionCount || 0);
    const datasetId = `query:${options.executionId}:results`;
    const drilldownDatasetId = `query:${options.executionId}:transactions`;
    const cardExpression = normalizedTextExpression(['card_number', 'account'], availableFields);
    const commonExpression = normalizedTextExpression(
        ['opponent_name', 'opponent_account', 'opponent_card_number'],
        availableFields,
    );
    const provider: AnalysisPluginV1DatasetProvider = {
        definition: {
            name: 'results',
            label: '共同交易特征分析结果',
            columns: RESULT_COLUMNS.map(column => ({ ...column })),
        },
        getPage: async (cursorValue, limit) => {
            assertNotAborted(options.signal);
            const cursor = decodeCursor(cursorValue);
            const query = options.caseKnex(RESULT_TABLE)
                .select([
                    'group_index', 'common_value', 'subject_name', 'card_number',
                    'transaction_count', 'total_amount',
                ])
                .where('execution_id', options.executionId);
            if (cursor) {
                query.andWhere(builder => builder
                    .where('common_value', '>', cursor.commonValue)
                    .orWhere(sameCommon => sameCommon
                        .where('common_value', cursor.commonValue)
                        .andWhere('card_number', '>', cursor.cardNumber)));
            }
            const pageRows = await query
                .orderBy('common_value', 'asc')
                .orderBy('card_number', 'asc')
                .limit(limit + 1) as unknown as Array<Record<string, string | number | boolean | null>>;
            const hasNextPage = pageRows.length > limit;
            const rows = pageRows.slice(0, limit);
            const lastRow = rows[rows.length - 1];
            return {
                rows: rows.map(row => ({
                    ...row,
                    drilldown_dataset_id: drilldownDatasetId,
                    drilldown_cursor: encodeCursor({
                        commonValue: String(row.common_value || ''),
                        cardNumber: String(row.card_number || ''),
                    }),
                })),
                nextCursor: hasNextPage && lastRow
                    ? encodeCursor({
                        commonValue: String(lastRow.common_value || ''),
                        cardNumber: String(lastRow.card_number || ''),
                    })
                    : null,
            };
        },
    };
    const drilldownProvider: AnalysisPluginV1DatasetProvider = {
        definition: {
            name: 'transactions',
            label: '共同交易特征流水明细',
            columns: [{ key: 'row_id', label: '流水ID', type: 'number' }],
        },
        getPage: async (cursorValue, limit) => {
            assertNotAborted(options.signal);
            const pair = decodeCursor(cursorValue);
            if (!pair) return { rows: [], nextCursor: null };
            const query = options.caseKnex('bank_transactions').select('id');
            applyCommonFeatureSelectionScope(
                query,
                options.caseKnex,
                options.selection,
                cardExpression,
                hasProfileLinks,
            );
            const rows = await query
                .andWhereRaw(`${cardExpression} = ?`, [pair.cardNumber])
                .andWhereRaw(`${commonExpression} = ?`, [pair.commonValue])
                .orderBy('id', 'asc')
                .limit(Math.min(limit, MAX_DRILLDOWN_IDS)) as unknown as Array<{ id: number | string }>;
            return {
                rows: rows.map(row => ({ row_id: row.id })),
                nextCursor: null,
            };
        },
    };

    return {
        result: {
            summary: {
                matchedCount: resultRows,
                resultRows,
                groupCount,
                transactionCount,
                executionMode: 'native-sql-materialized',
                truncated,
            },
            datasets: [{ datasetId, name: 'results', label: '共同交易特征分析结果' }],
        },
        usage: {
            queries: 2,
            rowsRead: transactionCount,
            resultRows,
            tempStorageBytes: 0,
            datasetsCreated: 1,
            durationMs: Date.now() - startedAt,
        },
        temporaryDatasets: {},
        datasetProviders: {
            [datasetId]: provider,
            [drilldownDatasetId]: drilldownProvider,
        },
        resultArtifact: options.resultArtifact,
        cleanup,
    };
}
