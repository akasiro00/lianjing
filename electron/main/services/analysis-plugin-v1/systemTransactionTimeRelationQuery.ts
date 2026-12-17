import type { Knex } from 'knex';

import { resolveAnalysisPluginV1Params } from '../../../common/analysisPluginV1';
import type { AnalysisPluginV1PackageRunResult, AnalysisPluginV1Selection } from './analysisPluginV1PackageRunner';
import { validateAnalysisPluginV1Selection } from './analysisPluginV1PackageRunner';
import type { AnalysisPluginV1DatasetProvider } from './analysisPluginV1DatasetProvider';
import { applySystemBankSelectionScope, resolveSystemBankSelectionValues } from './systemBankQueryScope';

interface TransactionTimeRelationOptions {
    caseKnex: Knex;
    executionId: string;
    packageDefinition: Parameters<typeof validateAnalysisPluginV1Selection>[0];
    resultArtifact: AnalysisPluginV1PackageRunResult['resultArtifact'];
    selection: AnalysisPluginV1Selection;
    params?: Record<string, unknown>;
    signal?: AbortSignal;
    onProgress?: (progress: { percent: number; message?: string }) => void;
}

interface RelationCursor {
    bankId: string | number;
    callId: string | number;
    position: number;
}

interface RelationSourceRow extends Record<string, unknown> {
    bank_id: string | number;
    call_id: string | number;
    call_type?: string;
    location?: string;
    base_station?: string;
}

const BANK_TABLE = 'bank_transactions';
const CALL_TABLE = 'call_logs';
const RESULT_COLUMNS = [
    { key: 'index', label: '序号', type: 'number' },
    { key: 'transaction_time', label: '交易时间', type: 'datetime' },
    { key: 'account_name', label: '本方户名', type: 'text' },
    { key: 'card_number', label: '本方卡号', type: 'text' },
    { key: 'amount', label: '交易金额', type: 'currency' },
    { key: 'opponent', label: '交易对手', type: 'text' },
    { key: 'relation_type', label: '关联类型', type: 'text' },
    { key: 'event_time', label: '通联时间', type: 'datetime' },
    { key: 'time_diff_minutes', label: '相差分钟', type: 'number' },
    { key: 'phone', label: '本机号码', type: 'text' },
    { key: 'other_number', label: '对方号码', type: 'text' },
    { key: 'other_name', label: '对方名称', type: 'text' },
    { key: 'event_summary', label: '事件摘要', type: 'text' },
    { key: 'row_id', label: '流水ID', type: 'number' },
    { key: 'row_ids', label: '流水ID列表', type: 'text' },
] as const;

function assertNotAborted(signal?: AbortSignal): void {
    if (!signal?.aborted) return;
    throw signal.reason instanceof Error ? signal.reason : new Error('Analysis execution cancelled');
}

function quoteIdentifier(value: string): string {
    return `"${value.replace(/"/g, '""')}"`;
}

function qualified(alias: string, field: string): string {
    return `${quoteIdentifier(alias)}.${quoteIdentifier(field)}`;
}

function textExpression(alias: string, fields: string[], availableFields: Set<string>): string {
    const candidates = fields.filter(field => availableFields.has(field));
    if (!candidates.length) return "''";
    return `COALESCE(${candidates.map(field => (
        `NULLIF(TRIM(CAST(${qualified(alias, field)} AS TEXT)), '')`
    )).join(', ')}, '')`;
}

function amountExpression(alias = 'b'): string {
    return `ABS(CAST(REPLACE(CAST(${qualified(alias, 'amount')} AS TEXT), ',', '') AS REAL))`;
}

function toText(value: unknown): string {
    return String(value ?? '').trim();
}

function encodeCursor(cursor: RelationCursor): string {
    return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(value: string | null): RelationCursor | null {
    if (!value) return null;
    try {
        const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as RelationCursor;
        if ((typeof parsed.bankId !== 'string' && typeof parsed.bankId !== 'number')
            || (typeof parsed.callId !== 'string' && typeof parsed.callId !== 'number')
            || !Number.isSafeInteger(parsed.position)
            || parsed.position < 0) {
            throw new Error('invalid cursor fields');
        }
        return parsed;
    } catch (error) {
        throw new Error(`Invalid transaction-time cursor: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function applyBankFilters(
    query: Knex.QueryBuilder,
    params: Record<string, unknown>,
): void {
    const minAmount = Math.max(0, Number(params.minAmount || 0));
    query.whereRaw(`${amountExpression('bank_transactions')} >= ?`, [minAmount]);
    const startDate = toText(params.startDate);
    const endDate = toText(params.endDate);
    if (startDate) query.andWhere('transaction_time', '>=', `${startDate} 00:00:00`);
    if (endDate) query.andWhere('transaction_time', '<=', `${endDate} 23:59:59`);
}

function applyCallScope(
    query: Knex.QueryBuilder,
    options: TransactionTimeRelationOptions,
    hasProfileLinks: boolean,
): void {
    const { profileIds } = resolveSystemBankSelectionValues(options.selection);
    if (!hasProfileLinks || profileIds.length === 0) {
        query.whereRaw('1 = 0');
        return;
    }
    query.whereExists(options.caseKnex('profile_data_links as links')
        .select(options.caseKnex.raw('1'))
        .where('links.source_table', CALL_TABLE)
        .whereIn('links.profile_id', profileIds)
        .whereRaw(`${qualified('links', 'source_id')} = ${qualified('c', 'id')}`));
}

function applyKeywordFilter(
    query: Knex.QueryBuilder,
    keyword: string,
    bankFields: Set<string>,
    callFields: Set<string>,
): void {
    if (!keyword) return;
    const expressions = [
        ...['account_name', 'card_number', 'account', 'opponent_name', 'opponent_account', 'opponent_card_number', 'summary', 'remark']
            .filter(field => bankFields.has(field))
            .map(field => `CAST(${qualified('b', field)} AS TEXT)`),
        ...['account_name', 'phone', 'opponent_name', 'other_number', 'call_type', 'location', 'base_station']
            .filter(field => callFields.has(field))
            .map(field => `CAST(${qualified('c', field)} AS TEXT)`),
    ];
    if (!expressions.length) return;
    const pattern = `%${keyword.toLowerCase()}%`;
    query.andWhere(builder => expressions.forEach((expression, index) => {
        const method = index === 0 ? 'whereRaw' : 'orWhereRaw';
        (builder as any)[method](`LOWER(${expression}) LIKE ?`, [pattern]);
    }));
}

function createBankScope(
    options: TransactionTimeRelationOptions,
    bankFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Knex.QueryBuilder {
    const selectedFields = [
        'id', 'transaction_time', 'amount', 'account_name', 'card_number', 'account',
        'opponent_name', 'opponent_account', 'opponent_card_number', 'summary', 'remark',
    ].filter(field => bankFields.has(field));
    const query = options.caseKnex(BANK_TABLE).select(selectedFields);
    applySystemBankSelectionScope(query, options.caseKnex, options.selection, bankFields, hasProfileLinks);
    applyBankFilters(query, params);
    return query;
}

function createRelationQuery(
    options: TransactionTimeRelationOptions,
    bankFields: Set<string>,
    callFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Knex.QueryBuilder {
    const windowMinutes = Math.max(1, Math.floor(Number(params.windowMinutes || 30)));
    const query = options.caseKnex
        .from(createBankScope(options, bankFields, hasProfileLinks, params).as('b'))
        .joinRaw(`CROSS JOIN ${quoteIdentifier(CALL_TABLE)} AS ${quoteIdentifier('c')}`)
        .whereRaw(`${qualified('c', 'call_time')} >= datetime(${qualified('b', 'transaction_time')}, ?)`
            + ` AND ${qualified('c', 'call_time')} <= datetime(${qualified('b', 'transaction_time')}, ?)`, [
            `-${windowMinutes} minutes`,
            `+${windowMinutes} minutes`,
        ]);
    applyCallScope(query, options, hasProfileLinks);
    applyKeywordFilter(query, toText(params.keyword), bankFields, callFields);
    return query;
}

function selectResultFields(
    query: Knex.QueryBuilder,
    caseKnex: Knex,
    bankFields: Set<string>,
    callFields: Set<string>,
): Knex.QueryBuilder {
    return query.select([
        caseKnex.raw(`${qualified('b', 'id')} AS ${quoteIdentifier('bank_id')}`),
        caseKnex.raw(`${qualified('c', 'id')} AS ${quoteIdentifier('call_id')}`),
        caseKnex.raw(`${qualified('b', 'transaction_time')} AS ${quoteIdentifier('transaction_time')}`),
        caseKnex.raw(`${textExpression('b', ['account_name'], bankFields)} AS ${quoteIdentifier('account_name')}`),
        caseKnex.raw(`${textExpression('b', ['card_number', 'account'], bankFields)} AS ${quoteIdentifier('card_number')}`),
        caseKnex.raw(`${amountExpression()} AS ${quoteIdentifier('amount')}`),
        caseKnex.raw(`${textExpression('b', ['opponent_name', 'opponent_account', 'opponent_card_number'], bankFields)} AS ${quoteIdentifier('opponent')}`),
        caseKnex.raw(`'通话' AS ${quoteIdentifier('relation_type')}`),
        caseKnex.raw(`${qualified('c', 'call_time')} AS ${quoteIdentifier('event_time')}`),
        caseKnex.raw(`CAST(ROUND(ABS((julianday(${qualified('c', 'call_time')}) - julianday(${qualified('b', 'transaction_time')})) * 1440)) AS INTEGER) AS ${quoteIdentifier('time_diff_minutes')}`),
        caseKnex.raw(`${textExpression('c', ['phone'], callFields)} AS ${quoteIdentifier('phone')}`),
        caseKnex.raw(`${textExpression('c', ['other_number'], callFields)} AS ${quoteIdentifier('other_number')}`),
        caseKnex.raw(`${textExpression('c', ['opponent_name'], callFields)} AS ${quoteIdentifier('other_name')}`),
        caseKnex.raw(`${textExpression('c', ['call_type'], callFields)} AS ${quoteIdentifier('call_type')}`),
        caseKnex.raw(`${textExpression('c', ['location'], callFields)} AS ${quoteIdentifier('location')}`),
        caseKnex.raw(`${textExpression('c', ['base_station'], callFields)} AS ${quoteIdentifier('base_station')}`),
    ]);
}

function emptyResult(options: TransactionTimeRelationOptions, startedAt: number): AnalysisPluginV1PackageRunResult {
    const datasetId = `query:${options.executionId}:results`;
    const provider: AnalysisPluginV1DatasetProvider = {
        definition: { name: 'results', label: '交易时间关联结果', columns: RESULT_COLUMNS.map(column => ({ ...column })) },
        getPage: async () => {
            assertNotAborted(options.signal);
            return { rows: [], nextCursor: null };
        },
    };
    return {
        result: {
            summary: { matchedCount: 0, materializedCount: 0, truncated: false, executionMode: 'native-time-window-provider' },
            datasets: [{ datasetId, name: 'results', label: '交易时间关联结果' }],
        },
        usage: { queries: 0, rowsRead: 0, resultRows: 0, tempStorageBytes: 0, datasetsCreated: 1, durationMs: Date.now() - startedAt },
        temporaryDatasets: {},
        datasetProviders: { [datasetId]: provider },
        resultArtifact: options.resultArtifact,
        cleanup: async () => undefined,
    };
}

export async function runSystemTransactionTimeRelationQuery(
    options: TransactionTimeRelationOptions,
): Promise<AnalysisPluginV1PackageRunResult> {
    const startedAt = Date.now();
    assertNotAborted(options.signal);
    validateAnalysisPluginV1Selection(options.packageDefinition, options.selection);
    const paramsResult = resolveAnalysisPluginV1Params(options.packageDefinition.manifest.params, options.params || {});
    if (!paramsResult.success) {
        throw new Error(`Invalid analysis plugin parameters: ${paramsResult.errors.join('; ')}`);
    }
    const params = paramsResult.values;
    const [hasBankTable, hasCallTable, hasProfileLinks] = await Promise.all([
        options.caseKnex.schema.hasTable(BANK_TABLE),
        options.caseKnex.schema.hasTable(CALL_TABLE),
        options.caseKnex.schema.hasTable('profile_data_links'),
    ]);
    if (!hasBankTable || !hasCallTable) return emptyResult(options, startedAt);
    const [bankColumnInfo, callColumnInfo] = await Promise.all([
        options.caseKnex(BANK_TABLE).columnInfo(),
        options.caseKnex(CALL_TABLE).columnInfo(),
    ]);
    const bankFields = new Set(Object.keys(bankColumnInfo));
    const callFields = new Set(Object.keys(callColumnInfo));
    for (const field of ['id', 'transaction_time', 'amount']) {
        if (!bankFields.has(field)) throw new Error(`Required bank field is unavailable: ${field}`);
    }
    for (const field of ['id', 'call_time']) {
        if (!callFields.has(field)) throw new Error(`Required call field is unavailable: ${field}`);
    }

    options.onProgress?.({ percent: 10, message: '正在执行交易与通话时间窗口连接' });
    const maxResultRows = options.packageDefinition.manifest.budget.maxResultRows;
    const cappedMatches = createRelationQuery(options, bankFields, callFields, hasProfileLinks, params)
        .select({ bank_id: 'b.id', call_id: 'c.id' })
        .limit(maxResultRows + 1);
    const [matchCountRow, bankCountRow, callCountRow] = await Promise.all([
        options.caseKnex.from(cappedMatches.as('matches'))
            .count<{ count: number | string }>({ count: '*' }).first(),
        createBankScope(options, bankFields, hasProfileLinks, params)
            .clearSelect().count<{ count: number | string }>({ count: 'id' }).first(),
        (() => {
            const query = options.caseKnex({ c: CALL_TABLE });
            applyCallScope(query, options, hasProfileLinks);
            return query.count<{ count: number | string }>({ count: 'c.id' }).first();
        })(),
    ]);
    assertNotAborted(options.signal);
    const cappedCount = Number(matchCountRow?.count || 0);
    const matchedCount = cappedCount;
    const truncated = cappedCount > maxResultRows;
    const rowsRead = Number(bankCountRow?.count || 0) + Number(callCountRow?.count || 0);
    const datasetId = `query:${options.executionId}:results`;
    const provider: AnalysisPluginV1DatasetProvider = {
        definition: {
            name: 'results',
            label: '交易时间关联结果',
            columns: RESULT_COLUMNS.map(column => ({ ...column })),
        },
        getPage: async (cursorValue, requestedLimit) => {
            assertNotAborted(options.signal);
            const cursor = decodeCursor(cursorValue);
            const remaining = maxResultRows - (cursor?.position || 0);
            if (remaining <= 0) return { rows: [], nextCursor: null };
            const limit = Math.min(requestedLimit, remaining);
            // OR 形式的复合 keyset（b.id > x OR (b.id = x AND c.id > y)）无法被 SQLite 下推，
            // 每翻一页都会全量重算整个时间窗 JOIN。拆成两条纯 AND 查询（各自可下推利用索引）：
            // ① 游标所在银行流水行的剩余通话；② 其后的银行流水行。按 (b.id, c.id) 顺序拼接，结果等价
            let sourceRows: RelationSourceRow[];
            if (!cursor) {
                const query = createRelationQuery(options, bankFields, callFields, hasProfileLinks, params);
                selectResultFields(query, options.caseKnex, bankFields, callFields);
                sourceRows = await query
                    .orderBy('b.id', 'asc')
                    .orderBy('c.id', 'asc')
                    .limit(limit + 1) as RelationSourceRow[];
            } else {
                const sameBankQuery = createRelationQuery(options, bankFields, callFields, hasProfileLinks, params)
                    .andWhere('b.id', cursor.bankId)
                    .andWhere('c.id', '>', cursor.callId);
                selectResultFields(sameBankQuery, options.caseKnex, bankFields, callFields);
                sourceRows = await sameBankQuery
                    .orderBy('c.id', 'asc')
                    .limit(limit + 1) as RelationSourceRow[];
                if (sourceRows.length <= limit) {
                    const nextBanksQuery = createRelationQuery(options, bankFields, callFields, hasProfileLinks, params)
                        .andWhere('b.id', '>', cursor.bankId);
                    selectResultFields(nextBanksQuery, options.caseKnex, bankFields, callFields);
                    const nextRows = await nextBanksQuery
                        .orderBy('b.id', 'asc')
                        .orderBy('c.id', 'asc')
                        .limit(limit + 1 - sourceRows.length) as RelationSourceRow[];
                    sourceRows = sourceRows.concat(nextRows);
                }
            }
            assertNotAborted(options.signal);
            const hasNextPage = sourceRows.length > limit && (cursor?.position || 0) + limit < maxResultRows;
            const pageRows = sourceRows.slice(0, limit);
            const position = cursor?.position || 0;
            const rows = pageRows.map((row, index) => {
                const eventSummary = [row.call_type, row.location, row.base_station].map(toText).filter(Boolean).join(' / ');
                return {
                    index: position + index + 1,
                    transaction_time: toText(row.transaction_time),
                    account_name: toText(row.account_name),
                    card_number: toText(row.card_number),
                    amount: Number(row.amount || 0),
                    opponent: toText(row.opponent),
                    relation_type: toText(row.relation_type),
                    event_time: toText(row.event_time),
                    time_diff_minutes: Number(row.time_diff_minutes || 0),
                    phone: toText(row.phone),
                    other_number: toText(row.other_number),
                    other_name: toText(row.other_name),
                    event_summary: eventSummary,
                    row_id: row.bank_id,
                    row_ids: JSON.stringify([row.bank_id]),
                };
            });
            const last = pageRows[pageRows.length - 1];
            return {
                rows,
                nextCursor: hasNextPage && last ? encodeCursor({
                    bankId: last.bank_id,
                    callId: last.call_id,
                    position: position + pageRows.length,
                }) : null,
            };
        },
    };
    options.onProgress?.({ percent: 100, message: '交易时间关联分析完成' });
    assertNotAborted(options.signal);
    return {
        result: {
            summary: {
                matchedCount,
                materializedCount: 0,
                truncated,
                matchedCountIsLowerBound: truncated,
                executionMode: 'native-time-window-provider',
                rowsRead,
            },
            datasets: [{ datasetId, name: 'results', label: '交易时间关联结果' }],
        },
        usage: {
            queries: 3,
            rowsRead,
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
