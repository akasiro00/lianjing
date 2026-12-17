import type { Knex } from 'knex';

import {
    resolveAnalysisPluginV1Params,
    type AnalysisPluginV1Package,
} from '../../../common/analysisPluginV1';
import type { CompiledAnalysisResultVue } from './resultVueCompiler';
import type { AnalysisPluginV1DatasetProvider } from './analysisPluginV1DatasetProvider';
import {
    applySystemBankSelectionScope,
    buildSystemBankSelectionQueries,
} from './systemBankQueryScope';
import {
    validateAnalysisPluginV1Selection,
    type AnalysisPluginV1PackageRunResult,
    type AnalysisPluginV1Selection,
} from './analysisPluginV1PackageRunner';

interface TimelineCursor {
    lastId: number;
    lastTime: string | null;
    position: number;
}

interface TimelineQueryOptions {
    caseKnex: Knex;
    executionId: string;
    packageDefinition: AnalysisPluginV1Package;
    resultArtifact: CompiledAnalysisResultVue;
    selection: AnalysisPluginV1Selection;
    params?: Record<string, unknown>;
    signal?: AbortSignal;
}

const TIMELINE_COLUMNS = [
    { key: 'transaction_time', label: '交易时间', type: 'datetime' },
    { key: 'account_name', label: '本方户名', type: 'text' },
    { key: 'card_number', label: '本方卡号', type: 'text' },
    { key: 'amount', label: '交易金额', type: 'currency' },
    { key: 'flag', label: '借贷标志', type: 'text' },
    { key: 'opponent', label: '对方信息', type: 'text' },
    { key: 'summary', label: '交易摘要', type: 'text' },
    { key: 'row_id', label: '流水ID', type: 'text' },
    { key: 'row_ids', label: '流水ID列表', type: 'text' },
] as const;

const SOURCE_FIELDS = [
    'id', 'transaction_time', 'account_name', 'account', 'card_number', 'amount',
    'debit_credit_flag', 'transaction_type', 'opponent_name', 'opponent_account',
    'opponent_card_number', 'summary', 'remark',
];

function encodeCursor(cursor: TimelineCursor): string {
    return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(value: string | null): TimelineCursor | null {
    if (!value) return null;
    try {
        const cursor = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Partial<TimelineCursor>;
        if (!Number.isSafeInteger(cursor.lastId) || Number(cursor.lastId) < 1
            || !Number.isSafeInteger(cursor.position) || Number(cursor.position) < 0
            || (cursor.lastTime !== null
                && (typeof cursor.lastTime !== 'string' || cursor.lastTime.length > 100))) {
            throw new Error('invalid timeline cursor');
        }
        return cursor as TimelineCursor;
    } catch (error) {
        throw new Error(`Invalid timeline result cursor: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function applyParams(
    query: Knex.QueryBuilder,
    params: Record<string, unknown>,
    availableFields: Set<string>,
): void {
    const minAmount = Math.max(0, Number(params.minAmount || 0));
    if (minAmount > 0) {
        if (availableFields.has('amount')) query.andWhereRaw('ABS(CAST(?? AS REAL)) >= ?', ['amount', minAmount]);
        else query.andWhereRaw('1 = 0');
    }
    const startDate = typeof params.startDate === 'string' ? params.startDate.trim() : '';
    const endDate = typeof params.endDate === 'string' ? params.endDate.trim() : '';
    if ((startDate || endDate) && !availableFields.has('transaction_time')) {
        query.andWhereRaw('1 = 0');
        return;
    }
    if (startDate) query.andWhere('transaction_time', '>=', startDate);
    if (endDate) query.andWhere('transaction_time', '<=', `${endDate} 23:59:59`);
}

function toText(value: unknown): string {
    return value === null || value === undefined ? '' : String(value).trim();
}

function toAmount(value: unknown): number {
    const parsed = Number(String(value ?? '').replace(/,/g, ''));
    return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
}

function assertNotAborted(signal?: AbortSignal): void {
    if (!signal?.aborted) return;
    throw signal.reason instanceof Error ? signal.reason : new Error('Analysis execution cancelled');
}

export async function runSystemTransactionTimelineQuery(
    options: TimelineQueryOptions,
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

    const tableName = 'bank_transactions';
    const columnInfo = await options.caseKnex(tableName).columnInfo();
    assertNotAborted(options.signal);
    const availableFields = new Set(Object.keys(columnInfo));
    if (!availableFields.has('id')) throw new Error('Bank transaction table has no id field');
    const hasProfileLinks = await options.caseKnex.schema.hasTable('profile_data_links');
    const buildBaseQuery = () => {
        const query = options.caseKnex(tableName);
        applySystemBankSelectionScope(
            query,
            options.caseKnex,
            options.selection,
            availableFields,
            hasProfileLinks,
        );
        applyParams(query, paramsResult.values, availableFields);
        return query;
    };
    const buildPageQueries = () => buildSystemBankSelectionQueries(
        options.caseKnex,
        tableName,
        options.selection,
        availableFields,
        hasProfileLinks,
    ).map((query) => {
        applyParams(query, paramsResult.values, availableFields);
        return query;
    });

    const countRow = await buildBaseQuery().count<{ matchedCount: number | string }>({ matchedCount: 'id' }).first();
    assertNotAborted(options.signal);
    const matchedCount = Number(countRow?.matchedCount || 0);
    const datasetId = `query:${options.executionId}:results`;
    const selectedFields = SOURCE_FIELDS.filter(field => availableFields.has(field));
    const hasTransactionTime = availableFields.has('transaction_time');
    const provider: AnalysisPluginV1DatasetProvider = {
        definition: {
            name: 'results',
            label: '分析结果',
            columns: TIMELINE_COLUMNS.map(column => ({ ...column })),
        },
        getPage: async (cursorValue, limit) => {
            assertNotAborted(options.signal);
            const cursor = decodeCursor(cursorValue);
            const sourcePages = await Promise.all(buildPageQueries().map(async (query) => {
                query.select(selectedFields);
                if (cursor) {
                    if (hasTransactionTime) {
                        query.andWhere((builder) => {
                            if (cursor.lastTime === null) {
                                builder.where((sameTime) => sameTime
                                    .whereNull('transaction_time')
                                    .andWhere('id', '>', cursor.lastId))
                                    .orWhereNotNull('transaction_time');
                            } else {
                                builder.where('transaction_time', '>', cursor.lastTime)
                                    .orWhere((sameTime) => sameTime
                                        .where('transaction_time', cursor.lastTime)
                                        .andWhere('id', '>', cursor.lastId));
                            }
                        });
                    } else {
                        query.andWhere('id', '>', cursor.lastId);
                    }
                }
                if (hasTransactionTime) query.orderBy('transaction_time', 'asc');
                query.orderBy('id', 'asc').limit(limit + 1);
                return await query as unknown as Array<Record<string, unknown>>;
            }));
            assertNotAborted(options.signal);
            const rowsById = new Map<string, Record<string, unknown>>();
            sourcePages.flat().forEach(row => rowsById.set(`${typeof row.id}:${String(row.id)}`, row));
            const mergedRows = Array.from(rowsById.values()).sort((left, right) => {
                if (hasTransactionTime) {
                    const leftTime = left.transaction_time === null || left.transaction_time === undefined
                        ? null
                        : String(left.transaction_time);
                    const rightTime = right.transaction_time === null || right.transaction_time === undefined
                        ? null
                        : String(right.transaction_time);
                    if (leftTime !== rightTime) {
                        if (leftTime === null) return -1;
                        if (rightTime === null) return 1;
                        const compared = leftTime.localeCompare(rightTime);
                        if (compared !== 0) return compared;
                    }
                }
                return Number(left.id) - Number(right.id);
            });
            const hasNextPage = mergedRows.length > limit || sourcePages.some(rows => rows.length > limit);
            const pageRows = mergedRows.slice(0, limit);
            const position = cursor?.position || 0;
            const rows = pageRows.map((row: Record<string, unknown>, index: number) => ({
                index: position + index + 1,
                transaction_time: toText(row.transaction_time),
                account_name: toText(row.account_name),
                card_number: toText(row.card_number || row.account),
                amount: toAmount(row.amount),
                flag: toText(row.debit_credit_flag || row.transaction_type),
                opponent: toText(row.opponent_name || row.opponent_account || row.opponent_card_number),
                summary: toText(row.summary || row.remark),
                row_id: typeof row.id === 'number' || typeof row.id === 'string' ? row.id : toText(row.id),
                row_ids: null,
            }));
            const lastRow = pageRows[pageRows.length - 1];
            return {
                rows,
                nextCursor: hasNextPage && lastRow
                    ? encodeCursor({
                        lastId: Number(lastRow.id),
                        lastTime: hasTransactionTime
                            ? lastRow.transaction_time === null || lastRow.transaction_time === undefined
                                ? null
                                : String(lastRow.transaction_time)
                            : null,
                        position: position + pageRows.length,
                    })
                    : null,
            };
        },
    };

    return {
        result: {
            summary: { matchedCount },
            datasets: [{ datasetId, name: 'results', label: '分析结果' }],
        },
        usage: {
            queries: 1,
            rowsRead: 0,
            resultRows: 0,
            tempStorageBytes: 0,
            datasetsCreated: 1,
            durationMs: Date.now() - startedAt,
        },
        temporaryDatasets: {},
        datasetProviders: { [datasetId]: provider },
        resultArtifact: options.resultArtifact,
        cleanup: async () => undefined,
    };
}
