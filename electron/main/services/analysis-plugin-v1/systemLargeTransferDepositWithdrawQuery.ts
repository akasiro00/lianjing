import type { Knex } from 'knex';
import { transactionDirectionOrDefault } from '../../../common/transactionDirection';

import {
    resolveAnalysisPluginV1Params,
    type AnalysisPluginV1Package,
} from '../../../common/analysisPluginV1';
import type { AnalysisPluginV1DatasetProvider } from './analysisPluginV1DatasetProvider';
import {
    validateAnalysisPluginV1Selection,
    type AnalysisPluginV1PackageRunResult,
    type AnalysisPluginV1Selection,
} from './analysisPluginV1PackageRunner';
import type { CompiledAnalysisResultVue } from './resultVueCompiler';
import {
    applySystemBankSelectionScope,
    buildSystemBankSelectionQueries,
} from './systemBankQueryScope';

interface LargeTransferCursor {
    lastId: number;
    position: number;
}

interface LargeTransferQueryOptions {
    caseKnex: Knex;
    executionId: string;
    packageDefinition: AnalysisPluginV1Package;
    resultArtifact: CompiledAnalysisResultVue;
    selection: AnalysisPluginV1Selection;
    params?: Record<string, unknown>;
    signal?: AbortSignal;
}

const RESULT_COLUMNS = [
    { key: 'index', label: '序号', type: 'number' },
    { key: 'type', label: '类型', type: 'text' },
    { key: 'account_name', label: '本方户名', type: 'text' },
    { key: 'card_number', label: '本方卡号', type: 'text' },
    { key: 'transaction_time', label: '交易时间', type: 'datetime' },
    { key: 'direction', label: '借贷标志', type: 'text' },
    { key: 'amount', label: '交易金额', type: 'currency' },
    { key: 'opponent', label: '对方信息', type: 'text' },
    { key: 'summary', label: '交易摘要', type: 'text' },
    { key: 'row_id', label: '流水 ID', type: 'number' },
] as const;

const SOURCE_FIELDS = [
    'id', 'transaction_time', 'amount', 'account_name', 'card_number', 'account',
    'debit_credit_flag', 'transaction_type', 'direction', 'opponent_name',
    'opponent_account', 'opponent_card_number', 'summary', 'remark',
];

function encodeCursor(cursor: LargeTransferCursor): string {
    return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(value: string | null): LargeTransferCursor | null {
    if (!value) return null;
    try {
        const cursor = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Partial<LargeTransferCursor>;
        if (!Number.isSafeInteger(cursor.lastId) || Number(cursor.lastId) < 1
            || !Number.isSafeInteger(cursor.position) || Number(cursor.position) < 0) {
            throw new Error('invalid large-transfer cursor');
        }
        return cursor as LargeTransferCursor;
    } catch (error) {
        throw new Error(`Invalid large-transfer result cursor: ${error instanceof Error ? error.message : String(error)}`);
    }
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

function classify(row: Record<string, unknown>): 'withdraw' | 'deposit' | 'transfer' {
    const content = [row.summary, row.remark, row.debit_credit_flag, row.transaction_type]
        .map(toText)
        .join(' ');
    if (/取现|取款|ATM取现|现金支取/.test(content)) return 'withdraw';
    if (/存现|存款|现金存入|柜台存/.test(content)) return 'deposit';
    return 'transfer';
}

function direction(row: Record<string, unknown>): string {
    const resolved = transactionDirectionOrDefault(
        row.debit_credit_flag || row.transaction_type || row.direction,
        row.amount,
    );
    return resolved === 'out' ? '出' : '进';
}

function contentExpression(availableFields: Set<string>): { sql: string; bindings: string[] } {
    const fields = ['summary', 'remark', 'debit_credit_flag', 'transaction_type']
        .filter(field => availableFields.has(field));
    if (fields.length === 0) return { sql: "''", bindings: [] };
    return {
        sql: fields.map(() => "COALESCE(CAST(?? AS TEXT), '')").join(" || ' ' || "),
        bindings: fields,
    };
}

function applyModeFilter(
    query: Knex.QueryBuilder,
    mode: string,
    availableFields: Set<string>,
): void {
    if (mode === 'all') return;
    const content = contentExpression(availableFields);
    const withdraw = `(${content.sql} LIKE '%取现%' OR ${content.sql} LIKE '%取款%' OR ${content.sql} LIKE '%ATM取现%' OR ${content.sql} LIKE '%现金支取%')`;
    const deposit = `(${content.sql} LIKE '%存现%' OR ${content.sql} LIKE '%存款%' OR ${content.sql} LIKE '%现金存入%' OR ${content.sql} LIKE '%柜台存%')`;
    const repeatedBindings = (times: number) => Array.from({ length: times }, () => content.bindings).flat();
    if (mode === 'withdraw') {
        query.andWhereRaw(withdraw, repeatedBindings(4));
    } else if (mode === 'deposit') {
        query.andWhereRaw(`NOT ${withdraw} AND ${deposit}`, [
            ...repeatedBindings(4),
            ...repeatedBindings(4),
        ]);
    } else if (mode === 'transfer') {
        query.andWhereRaw(`NOT ${withdraw} AND NOT ${deposit}`, [
            ...repeatedBindings(4),
            ...repeatedBindings(4),
        ]);
    }
}

export async function runSystemLargeTransferDepositWithdrawQuery(
    options: LargeTransferQueryOptions,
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
    for (const field of ['id', 'transaction_time', 'amount']) {
        if (!availableFields.has(field)) throw new Error(`Required bank field is unavailable: ${field}`);
    }
    const hasProfileLinks = await options.caseKnex.schema.hasTable('profile_data_links');
    const threshold = Math.max(0, Number(paramsResult.values.amountThreshold || 0));
    const mode = toText(paramsResult.values.mode || 'all');
    const buildBaseQuery = () => {
        const query = options.caseKnex(tableName);
        applySystemBankSelectionScope(
            query,
            options.caseKnex,
            options.selection,
            availableFields,
            hasProfileLinks,
        );
        query.andWhereRaw('ABS(CAST(?? AS REAL)) >= ?', ['amount', threshold]);
        applyModeFilter(query, mode, availableFields);
        return query;
    };
    const buildPageQueries = () => buildSystemBankSelectionQueries(
        options.caseKnex,
        tableName,
        options.selection,
        availableFields,
        hasProfileLinks,
    ).map((query) => {
        query.andWhereRaw('ABS(CAST(?? AS REAL)) >= ?', ['amount', threshold]);
        applyModeFilter(query, mode, availableFields);
        return query;
    });

    const summaryRow = await buildBaseQuery()
        .select(options.caseKnex.raw('COUNT(??) AS matchedCount', ['id']))
        .select(options.caseKnex.raw('COALESCE(SUM(ABS(CAST(?? AS REAL))), 0) AS totalAmount', ['amount']))
        .first() as unknown as { matchedCount?: number | string; totalAmount?: number | string } | undefined;
    assertNotAborted(options.signal);
    const matchedCount = Number(summaryRow?.matchedCount || 0);
    const totalAmount = Number(Number(summaryRow?.totalAmount || 0).toFixed(2));
    const datasetId = `query:${options.executionId}:matches`;
    const selectedFields = SOURCE_FIELDS.filter(field => availableFields.has(field));
    const provider: AnalysisPluginV1DatasetProvider = {
        definition: {
            name: 'matches',
            label: '大额转账存取明细',
            columns: RESULT_COLUMNS.map(column => ({ ...column })),
        },
        getPage: async (cursorValue, limit) => {
            assertNotAborted(options.signal);
            const cursor = decodeCursor(cursorValue);
            const sourcePages = await Promise.all(buildPageQueries().map(async (query) => {
                query.select(selectedFields);
                if (cursor) query.andWhere('id', '>', cursor.lastId);
                return await query.orderBy('id', 'asc').limit(limit + 1) as unknown as Array<Record<string, unknown>>;
            }));
            assertNotAborted(options.signal);
            const rowsById = new Map<string, Record<string, unknown>>();
            sourcePages.flat().forEach(row => rowsById.set(`${typeof row.id}:${String(row.id)}`, row));
            const mergedRows = Array.from(rowsById.values()).sort((left, right) => Number(left.id) - Number(right.id));
            const hasNextPage = mergedRows.length > limit || sourcePages.some(rows => rows.length > limit);
            const pageRows = mergedRows.slice(0, limit);
            const position = cursor?.position || 0;
            const rows = pageRows.map((row: Record<string, unknown>, index: number) => {
                const category = classify(row);
                return {
                    index: position + index + 1,
                    type: category === 'withdraw' ? '取款' : category === 'deposit' ? '存款' : '转账',
                    account_name: toText(row.account_name),
                    card_number: toText(row.card_number || row.account),
                    transaction_time: toText(row.transaction_time),
                    direction: direction(row),
                    amount: Number(toAmount(row.amount).toFixed(2)),
                    opponent: toText(row.opponent_name || row.opponent_account || row.opponent_card_number),
                    summary: toText(row.summary || row.remark),
                    row_id: typeof row.id === 'number' || typeof row.id === 'string' ? row.id : toText(row.id),
                };
            });
            const lastRow = pageRows[pageRows.length - 1];
            return {
                rows,
                nextCursor: hasNextPage && lastRow
                    ? encodeCursor({
                        lastId: Number(lastRow.id),
                        position: position + pageRows.length,
                    })
                    : null,
            };
        },
    };

    return {
        result: {
            summary: { matchedCount, totalAmount },
            datasets: [{ datasetId, name: 'matches', label: '大额转账存取明细' }],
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
