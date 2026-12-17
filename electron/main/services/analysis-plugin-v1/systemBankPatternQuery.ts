import type { Knex } from 'knex';
import { transactionDirectionSql } from '../../database/transactionDirectionSql';

import { resolveAnalysisPluginV1Params } from '../../../common/analysisPluginV1';
import { transactionDirectionOrDefault } from '../../../common/transactionDirection';
import type { AnalysisPluginV1PackageRunResult, AnalysisPluginV1Selection } from './analysisPluginV1PackageRunner';
import { validateAnalysisPluginV1Selection } from './analysisPluginV1PackageRunner';
import type { AnalysisPluginV1DatasetProvider } from './analysisPluginV1DatasetProvider';
import {
    applySystemBankSelectionScope,
    buildSystemBankSelectionQueries,
    resolveSystemBankSelectionValues,
} from './systemBankQueryScope';

type NativeBankPatternPluginId =
    | 'account_appear_disappear'
    | 'multi_person_fund_collision'
    | 'com.sjfx.system.fast-pass'
    | 'com.sjfx.system.large-amount'
    | 'mutual_transaction';

interface NativeBankPatternOptions {
    caseKnex: Knex;
    executionId: string;
    pluginId: NativeBankPatternPluginId;
    packageDefinition: Parameters<typeof validateAnalysisPluginV1Selection>[0];
    resultArtifact: AnalysisPluginV1PackageRunResult['resultArtifact'];
    selection: AnalysisPluginV1Selection;
    params?: Record<string, unknown>;
    signal?: AbortSignal;
    onProgress?: (progress: { percent: number; message?: string }) => void;
}

type ResultRow = Record<string, string | number | boolean | null>;

interface StoredPatternRow {
    position: number;
    row: ResultRow;
}

interface PatternAggregation {
    rows: StoredPatternRow[];
    matchedCount: number;
    rowsRead?: number;
    queries?: number;
}

interface MutualSubject {
    key: string;
    label: string;
}

interface MutualPair {
    subjectA: MutualSubject;
    subjectB: MutualSubject;
    transactionCount: number;
    aToBAmount: number;
    bToAAmount: number;
    incomeAmount: number;
    expenseAmount: number;
    rowIds: Array<string | number>;
}

const RESULT_TABLE = 'analysis_system_bank_pattern_results';
const STALE_RESULT_AGE_MS = 24 * 60 * 60 * 1_000;
const RESULT_FLUSH_SIZE = 5_000;
const RESULT_INSERT_BATCH_SIZE = 250;
const MUTUAL_SCAN_PAGE_SIZE = 5_000;
// 同一笔转账在转出方、转入方流水中的记账时间可能不同（跨行清算、节假日顺延），配对时允许的最大时间差
const MUTUAL_MIRROR_TOLERANCE_MS = 72 * 60 * 60 * 1_000;
const DRILLDOWN_LIMIT = 200;
const resultTableReady = new WeakMap<Knex, Promise<void>>();

const RESULT_COLUMNS: Record<NativeBankPatternPluginId, Array<{
    key: string;
    label: string;
    type: 'number' | 'boolean' | 'date' | 'text' | 'currency' | 'datetime' | 'percent';
}>> = {
    account_appear_disappear: [
        { key: 'index', label: '序号', type: 'number' },
        { key: 'status_label', label: '状态', type: 'text' },
        { key: 'account_name', label: '户名', type: 'text' },
        { key: 'card_number', label: '卡号/账号', type: 'text' },
        { key: 'anchor_date', label: '锚点日期', type: 'date' },
        { key: 'transaction_count', label: '交易笔数', type: 'number' },
        { key: 'total_amount', label: '交易金额', type: 'number' },
    ],
    multi_person_fund_collision: [
        { key: 'index', label: '序号', type: 'number' },
        { key: 'collision_type', label: '碰撞条件', type: 'text' },
        { key: 'collision_key', label: '碰撞关键值', type: 'text' },
        { key: 'involved_people', label: '涉及人员', type: 'text' },
        { key: 'cards', label: '涉及卡号', type: 'text' },
        { key: 'people_count', label: '人数', type: 'number' },
        { key: 'transaction_count', label: '交易笔数', type: 'number' },
        { key: 'total_amount', label: '交易总额', type: 'number' },
        { key: 'max_amount', label: '最大金额', type: 'number' },
    ],
    'com.sjfx.system.fast-pass': [
        { key: 'card_number', label: '卡号/账号', type: 'text' },
        { key: 'account_name', label: '户名', type: 'text' },
        { key: 'date', label: '日期', type: 'date' },
        { key: 'total_in', label: '流入金额', type: 'number' },
        { key: 'total_out', label: '流出金额', type: 'number' },
        { key: 'ratio', label: '流出比例', type: 'number' },
    ],
    'com.sjfx.system.large-amount': [
        { key: 'transaction_time', label: '交易时间', type: 'datetime' },
        { key: 'account_name', label: '户名', type: 'text' },
        { key: 'card_number', label: '卡号/账号', type: 'text' },
        { key: 'amount', label: '金额', type: 'number' },
        { key: 'opponent_name', label: '对方名称', type: 'text' },
        { key: 'opponent_account', label: '对方账号', type: 'text' },
        { key: 'summary', label: '摘要', type: 'text' },
    ],
    mutual_transaction: [
        { key: 'subject_a_key', label: '对象A标识', type: 'text' },
        { key: 'subject_a', label: '对象A', type: 'text' },
        { key: 'subject_b_key', label: '对象B标识', type: 'text' },
        { key: 'subject_b', label: '对象B', type: 'text' },
        { key: 'transaction_count', label: '交易次数', type: 'number' },
        { key: 'a_to_b_amount', label: 'A转B金额', type: 'number' },
        { key: 'b_to_a_amount', label: 'B转A金额', type: 'number' },
    ],
};

function assertNotAborted(signal?: AbortSignal): void {
    if (!signal?.aborted) return;
    throw signal.reason instanceof Error ? signal.reason : new Error('Analysis execution cancelled');
}

function quoteIdentifier(value: string): string {
    return `"${value.replace(/"/g, '""')}"`;
}

function textExpression(fields: string[], availableFields: Set<string>): string {
    const candidates = fields.filter(field => availableFields.has(field));
    if (!candidates.length) return "''";
    return `COALESCE(${candidates.map(field => `NULLIF(TRIM(CAST(${quoteIdentifier(field)} AS TEXT)), '')`).join(', ')}, '')`;
}

function amountExpression(availableFields: Set<string>): string {
    return availableFields.has('amount')
        ? `ABS(COALESCE(CAST(${quoteIdentifier('amount')} AS REAL), 0))`
        : '0';
}

function directionExpression(availableFields: Set<string>): string {
    // 统一方向判定（审查报告 L-5），与 electron/common/transactionDirection.ts 同一口径；无法判定时按收入
    const flag = textExpression(['debit_credit_flag', 'transaction_type'], availableFields);
    const amount = availableFields.has('amount') ? quoteIdentifier('amount') : 'NULL';
    return transactionDirectionSql(flag, amount, 'in');
}

function toText(value: unknown): string {
    return String(value ?? '').trim();
}

function toAmount(value: unknown): number {
    const parsed = Number(String(value ?? '').replace(/,/g, ''));
    return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
}

/** 把 `YYYY-MM-DD HH:mm:ss` 解析为可比较的毫秒数（只用于求时间差，不涉及时区）；无法解析返回 NaN */
function parseLocalTimeMs(value: unknown): number {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(toText(value));
    if (!match) return Number.NaN;
    return Date.UTC(
        Number(match[1]), Number(match[2]) - 1, Number(match[3]),
        Number(match[4] || 0), Number(match[5] || 0), Number(match[6] || 0),
    );
}

function transactionDirection(flagValue: unknown, amountValue: unknown): 'in' | 'out' {
    return transactionDirectionOrDefault(flagValue, amountValue);
}

function encodeCursor(value: Record<string, unknown>): string {
    return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function decodeCursor(value: string | null): Record<string, unknown> | null {
    if (!value) return null;
    try {
        const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid cursor');
        return parsed;
    } catch (error) {
        throw new Error(`Invalid bank-pattern cursor: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function addDays(dateText: string, days: number): string {
    const date = new Date(`${dateText}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) return dateText;
    date.setUTCDate(date.getUTCDate() + Math.max(0, days));
    return date.toISOString().slice(0, 10);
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
                    table.index(['execution_id', 'position'], 'idx_system_bank_pattern_result_page');
                    table.index(['created_at'], 'idx_system_bank_pattern_result_created');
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

function createScopedQuery(
    options: NativeBankPatternOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
): Knex.QueryBuilder {
    const query = options.caseKnex('bank_transactions');
    applySystemBankSelectionScope(query, options.caseKnex, options.selection, availableFields, hasProfileLinks);
    return query;
}

/**
 * 多人碰撞的取数范围（审查报告 M-6）：选择范围 + 金额下限 + 日期，并排除"对手是另一位被选对象"的流水。
 * A 转给 B 的同一笔钱在双方流水里各有一条，同日同网点/同金额，会构成一个必然的"2 人碰撞"。
 * 汇总和钻取共用，保证钻取明细与汇总一致。
 */
function createCollisionScopedQuery(
    options: NativeBankPatternOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Knex.QueryBuilder {
    const query = createScopedQuery(options, availableFields, hasProfileLinks);
    query.andWhereRaw(`${amountExpression(availableFields)} >= ?`, [Math.max(0, Number(params.minAmount || 0))]);
    applyDateFilters(query, params, availableFields);
    const { bankCards } = resolveSystemBankSelectionValues(options.selection);
    const opponentCardFields = ['opponent_card_number', 'opponent_account'].filter(field => availableFields.has(field));
    for (const field of opponentCardFields) {
        if (bankCards.length) query.andWhere(builder => builder.whereNull(field).orWhereNotIn(field, bankCards));
    }
    if (availableFields.has('opponent_name') && availableFields.has('account_name')) {
        const selectedNames = createScopedQuery(options, availableFields, hasProfileLinks)
            .distinct('account_name')
            .whereNotNull('account_name')
            .andWhereRaw("TRIM(account_name) <> ''");
        query.andWhere(builder => builder
            .whereNull('opponent_name')
            .orWhereRaw("TRIM(opponent_name) = ''")
            .orWhereNotIn('opponent_name', selectedNames));
    }
    return query;
}

function applyDateFilters(
    query: Knex.QueryBuilder,
    params: Record<string, unknown>,
    availableFields: Set<string>,
): void {
    if (!availableFields.has('transaction_time')) return;
    const startDate = toText(params.startDate);
    const endDate = toText(params.endDate);
    if (startDate) query.andWhere('transaction_time', '>=', startDate);
    if (endDate) query.andWhere('transaction_time', '<=', `${endDate}\uffff`);
}

function matchedCountFromRows(rows: Array<Record<string, unknown>>): number {
    return Number(rows[0]?.matched_count || 0);
}

async function aggregateAccountChanges(
    options: NativeBankPatternOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Promise<PatternAggregation> {
    const account = textExpression(['card_number', 'account'], availableFields);
    const accountName = textExpression(['account_name'], availableFields);
    const transactionTime = availableFields.has('transaction_time') ? quoteIdentifier('transaction_time') : "''";
    if (account === "''" || transactionTime === "''") return { rows: [], matchedCount: 0, queries: 1 };

    // 锚点必须由用户指定：流水是历史调证数据，用"今天"做锚点会把几乎所有账号判为"消失"
    const anchorDate = toText(params.anchorDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(anchorDate)) {
        throw new Error('请先设置锚点时间（YYYY-MM-DD），再运行新增/消失账号分析');
    }
    const endDate = addDays(anchorDate, Number(params.daysAfter || 0));
    const firstDate = `SUBSTR(MIN(${transactionTime}), 1, 10)`;
    const lastDate = `SUBSTR(MAX(${transactionTime}), 1, 10)`;
    const maxRows = options.packageDefinition.manifest.budget.maxResultRows;
    const query = createScopedQuery(options, availableFields, hasProfileLinks)
        .select(options.caseKnex.raw(`${account} AS card_number`))
        .select(options.caseKnex.raw(`MIN(${accountName}) AS account_name`))
        .select(options.caseKnex.raw(`${firstDate} AS first_date`))
        .select(options.caseKnex.raw(`${lastDate} AS last_date`))
        .count<{ transaction_count: number | string }>({ transaction_count: 'id' })
        .select(options.caseKnex.raw(`ROUND(SUM(${amountExpression(availableFields)}), 2) AS total_amount`))
        .select(options.caseKnex.raw('COUNT(*) OVER() AS matched_count'))
        .andWhereRaw(`${account} <> ''`)
        .andWhereRaw(`${transactionTime} <> ''`)
        .groupByRaw(account)
        .havingRaw('COUNT(*) >= ?', [Math.max(1, Number(params.minCount || 1))])
        .havingRaw(`SUM(${amountExpression(availableFields)}) >= ?`, [Math.max(0, Number(params.minAmount || 0))])
        .havingRaw(`((${firstDate} >= ? AND ${firstDate} <= ?) OR ${lastDate} < ?)`, [anchorDate, endDate, anchorDate])
        .orderByRaw(`${firstDate} ASC, ${account} ASC`)
        .limit(maxRows + 1);
    const rawRows = await query as unknown as Array<Record<string, unknown>>;
    const matchedCount = matchedCountFromRows(rawRows);
    const rows = rawRows.slice(0, maxRows).map((row, index) => ({
        position: index + 1,
        row: {
            index: index + 1,
            status_label: String(row.first_date || '') >= anchorDate ? '新增' : '消失',
            account_name: toText(row.account_name),
            card_number: toText(row.card_number),
            anchor_date: anchorDate,
            transaction_count: Number(row.transaction_count || 0),
            total_amount: Number(row.total_amount || 0),
            row_ids: '[]',
        },
    }));
    return { rows, matchedCount, queries: 1 };
}

function parseFastPassTimestamp(value: string): number {
    const normalized = value.trim().replace(' ', 'T');
    const ms = Date.parse(normalized);
    if (Number.isFinite(ms)) return ms;
    const fallback = Date.parse(value);
    return Number.isFinite(fallback) ? fallback : NaN;
}

async function aggregateFastPass(
    options: NativeBankPatternOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Promise<PatternAggregation> {
    const account = textExpression(['card_number', 'account'], availableFields);
    const accountName = textExpression(['account_name'], availableFields);
    const transactionTime = availableFields.has('transaction_time') ? quoteIdentifier('transaction_time') : "''";
    if (account === "''" || transactionTime === "''") return { rows: [], matchedCount: 0, queries: 1 };

    const amount = amountExpression(availableFields);
    const direction = directionExpression(availableFields);
    const minAmount = Math.max(0, Number(params.minAmount || 10_000));
    const minRatio = Math.max(0, Number(params.matchRatio || 0.9));
    const timeWindowHours = Math.max(0.1, Number(params.timeWindowHours || 24));
    const windowMs = timeWindowHours * 3_600_000;
    const maxRows = options.packageDefinition.manifest.budget.maxResultRows;

    // 按卡号与时间升序拉取必要字段，基于 timeWindowHours 做“先进后出”滑动窗口聚合（修复审查报告 H-8）
    const rawRows = await createScopedQuery(options, availableFields, hasProfileLinks)
        .select('id')
        .select(options.caseKnex.raw(`${account} AS card_number`))
        .select(options.caseKnex.raw(`${accountName} AS account_name`))
        .select(options.caseKnex.raw(`${transactionTime} AS transaction_time`))
        .select(options.caseKnex.raw(`${amount} AS amount_val`))
        .select(options.caseKnex.raw(`${direction} AS dir_val`))
        .andWhereRaw(`${account} <> ''`)
        .andWhereRaw(`${transactionTime} <> ''`)
        .andWhereRaw(`${direction} IN ('in', 'out')`)
        .orderByRaw(`${account} ASC, ${transactionTime} ASC, id ASC`) as unknown as Array<Record<string, unknown>>;

    interface FastPassTx {
        id: number;
        timeMs: number;
        dateStr: string;
        amount: number;
        dir: 'in' | 'out';
        accountName: string;
    }

    const matched: Array<{
        card_number: string;
        account_name: string;
        date: string;
        total_in: number;
        total_out: number;
        ratio: number;
        row_ids: string;
    }> = [];

    const flushCard = (cardNumber: string, txs: FastPassTx[]) => {
        let i = 0;
        while (i < txs.length) {
            if (txs[i].dir !== 'in') {
                i += 1;
                continue;
            }
            const windowStart = txs[i].timeMs;
            const windowEnd = windowStart + windowMs;
            let totalIn = 0;
            let totalOut = 0;
            let name = txs[i].accountName;
            const date = txs[i].dateStr;
            const rowIds: number[] = [];
            let j = i;
            while (j < txs.length && txs[j].timeMs <= windowEnd) {
                const tx = txs[j];
                if (!name && tx.accountName) name = tx.accountName;
                if (tx.dir === 'in') {
                    totalIn += tx.amount;
                } else {
                    totalOut += tx.amount;
                }
                if (rowIds.length < 200) rowIds.push(tx.id);
                j += 1;
            }
            if (totalIn >= minAmount) {
                const ratio = totalOut / Math.max(totalIn, 1);
                if (ratio >= minRatio && ratio <= 1.2) {
                    matched.push({
                        card_number: cardNumber,
                        account_name: name,
                        date,
                        total_in: Number(totalIn.toFixed(2)),
                        total_out: Number(totalOut.toFixed(2)),
                        ratio: Number(ratio.toFixed(2)),
                        row_ids: JSON.stringify(rowIds),
                    });
                    i = j;
                    continue;
                }
            }
            i += 1;
        }
    };

    let currentCard = '';
    let cardTxs: FastPassTx[] = [];
    for (const row of rawRows) {
        const card = toText(row.card_number);
        const timeStr = toText(row.transaction_time);
        const timeMs = parseFastPassTimestamp(timeStr);
        if (!card || !Number.isFinite(timeMs)) continue;
        const dir = row.dir_val === 'in' ? 'in' : 'out';
        const amountVal = Number(row.amount_val || 0);
        if (amountVal <= 0) continue;

        if (card !== currentCard) {
            if (currentCard && cardTxs.length > 0) flushCard(currentCard, cardTxs);
            currentCard = card;
            cardTxs = [];
        }
        cardTxs.push({
            id: Number(row.id || 0),
            timeMs,
            dateStr: timeStr.slice(0, 10),
            amount: amountVal,
            dir,
            accountName: toText(row.account_name),
        });
    }
    if (currentCard && cardTxs.length > 0) flushCard(currentCard, cardTxs);

    const matchedCount = matched.length;
    const rows = matched.slice(0, maxRows).map((item, index) => ({
        position: index + 1,
        row: item,
    }));
    return { rows, matchedCount, queries: 1 };
}

async function aggregateLargeAmounts(
    options: NativeBankPatternOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Promise<PatternAggregation> {
    const amount = amountExpression(availableFields);
    const threshold = Math.max(0, Number(params.threshold || 50_000));
    const modulus = Math.max(1, Number(params.modulus || 10_000));
    const countRow = await createScopedQuery(options, availableFields, hasProfileLinks)
        .count<{ count: number | string }>({ count: 'id' })
        .andWhereRaw(`${amount} >= ?`, [threshold])
        .andWhereRaw(`ABS((${amount}) - ROUND((${amount}) / ?) * ?) < 0.000001`, [modulus, modulus])
        .first();
    return { rows: [], matchedCount: Number(countRow?.count || 0), queries: 1 };
}

async function getLargeAmountPage(
    options: NativeBankPatternOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
    cursorValue: string | null,
    requestedLimit: number,
): Promise<{ rows: ResultRow[]; nextCursor: string | null }> {
    const cursor = decodeCursor(cursorValue);
    const position = Math.max(0, Number(cursor?.position || 0));
    const lastId = Math.max(0, Number(cursor?.lastId || 0));
    const maxRows = options.packageDefinition.manifest.budget.maxResultRows;
    const remaining = Math.max(0, maxRows - position);
    const limit = Math.min(requestedLimit, remaining);
    if (!limit) return { rows: [], nextCursor: null };

    const amount = amountExpression(availableFields);
    const threshold = Math.max(0, Number(params.threshold || 50_000));
    const modulus = Math.max(1, Number(params.modulus || 10_000));
    const rawRows = await createScopedQuery(options, availableFields, hasProfileLinks)
        .select(options.caseKnex.raw(`${availableFields.has('id') ? quoteIdentifier('id') : 'NULL'} AS row_id`))
        .select(options.caseKnex.raw(`${textExpression(['transaction_time'], availableFields)} AS transaction_time`))
        .select(options.caseKnex.raw(`${textExpression(['account_name'], availableFields)} AS account_name`))
        .select(options.caseKnex.raw(`${textExpression(['card_number', 'account'], availableFields)} AS card_number`))
        .select(options.caseKnex.raw(`${amount} AS normalized_amount`))
        .select(options.caseKnex.raw(`${textExpression(['opponent_name'], availableFields)} AS opponent_name`))
        .select(options.caseKnex.raw(`${textExpression(['opponent_account', 'opponent_card_number'], availableFields)} AS opponent_account`))
        .select(options.caseKnex.raw(`${textExpression(['summary', 'remark'], availableFields)} AS summary`))
        .andWhere('id', '>', lastId)
        .andWhereRaw(`${amount} >= ?`, [threshold])
        .andWhereRaw(`ABS((${amount}) - ROUND((${amount}) / ?) * ?) < 0.000001`, [modulus, modulus])
        .orderBy('id', 'asc')
        .limit(limit + 1) as unknown as Array<Record<string, unknown>>;
    const hasNextPage = rawRows.length > limit && position + limit < maxRows;
    const pageRows = rawRows.slice(0, limit);
    const rows = pageRows.map(row => ({
        transaction_time: toText(row.transaction_time),
        account_name: toText(row.account_name),
        card_number: toText(row.card_number),
        amount: Number(row.normalized_amount || 0),
        opponent_name: toText(row.opponent_name),
        opponent_account: toText(row.opponent_account),
        summary: toText(row.summary),
        row_id: row.row_id === null || row.row_id === undefined ? null : Number(row.row_id),
    }));
    const last = pageRows[pageRows.length - 1];
    return {
        rows,
        nextCursor: hasNextPage && last
            ? encodeCursor({ position: position + pageRows.length, lastId: Number(last.row_id) })
            : null,
    };
}

async function aggregateCollisionMode(
    options: NativeBankPatternOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
    mode: 'same_day_location' | 'same_counter' | 'same_day_amount',
    limit: number,
): Promise<{ rows: Array<Record<string, unknown>>; matchedCount: number }> {
    const transactionTime = availableFields.has('transaction_time') ? quoteIdentifier('transaction_time') : "''";
    const day = `SUBSTR(${transactionTime}, 1, 10)`;
    const place = textExpression(['trading_outlet', 'branch_name', 'teller_code', 'terminal_number'], availableFields);
    const participant = textExpression(['account_name', 'card_number', 'account'], availableFields);
    const card = textExpression(['card_number', 'account'], availableFields);
    const amount = amountExpression(availableFields);
    const minPeople = Math.max(2, Number(params.minPeople || 2));
    if (mode === 'same_day_amount') {
        return aggregateAmountClusters(options, availableFields, hasProfileLinks, params, limit, minPeople);
    }
    const query = createCollisionScopedQuery(options, availableFields, hasProfileLinks, params)
        .select(options.caseKnex.raw(`${day} AS collision_day`))
        .select(options.caseKnex.raw(`${place} AS collision_value`))
        .select(options.caseKnex.raw(`REPLACE(GROUP_CONCAT(DISTINCT NULLIF(${participant}, '')), ',', '、') AS involved_people`))
        .select(options.caseKnex.raw(`REPLACE(GROUP_CONCAT(DISTINCT NULLIF(${card}, '')), ',', '、') AS cards`))
        .select(options.caseKnex.raw(`COUNT(DISTINCT NULLIF(${participant}, '')) AS people_count`))
        .select(options.caseKnex.raw(`COUNT(DISTINCT NULLIF(${card}, '')) AS card_count`))
        .count<{ transaction_count: number | string }>({ transaction_count: 'id' })
        .select(options.caseKnex.raw(`ROUND(SUM(${amount}), 2) AS total_amount`))
        .select(options.caseKnex.raw(`ROUND(MAX(${amount}), 2) AS max_amount`))
        .select(options.caseKnex.raw('COUNT(*) OVER() AS matched_count'))
        .andWhereRaw(`${day} <> ''`)
        .andWhereRaw(`${place} <> ''`)
        .groupByRaw(`${day}, ${place}`)
        .havingRaw(`COUNT(DISTINCT NULLIF(${participant}, '')) >= ?`, [minPeople])
        .orderByRaw(`${day} ASC, ${place} ASC`);
    const rows = await query.limit(Math.max(1, limit + 1)) as unknown as Array<Record<string, unknown>>;
    return { rows, matchedCount: matchedCountFromRows(rows) };
}

/**
 * 同日同金额碰撞：按天把金额排序，相邻两笔差值不超过容差就归入同一组（审查报告 M-6）。
 * 原来按 ROUND(金额/容差) 分桶，边界两侧只差几分钱的两笔会被分到不同桶。
 * 结果直接带上流水 id，钻取与汇总完全一致。
 */
async function aggregateAmountClusters(
    options: NativeBankPatternOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
    limit: number,
    minPeople: number,
): Promise<{ rows: Array<Record<string, unknown>>; matchedCount: number }> {
    if (!availableFields.has('transaction_time')) return { rows: [], matchedCount: 0 };
    const tolerance = Math.max(0, Number(params.amountTolerance || 0));
    const participant = textExpression(['account_name', 'card_number', 'account'], availableFields);
    const card = textExpression(['card_number', 'account'], availableFields);
    const amount = amountExpression(availableFields);
    const days = await createCollisionScopedQuery(options, availableFields, hasProfileLinks, params)
        .distinct(options.caseKnex.raw('SUBSTR(??, 1, 10) AS day', ['transaction_time']))
        .whereRaw("TRIM(COALESCE(??, '')) <> ''", ['transaction_time'])
        .orderBy('day', 'asc') as Array<{ day: string }>;
    const rows: Array<Record<string, unknown>> = [];
    let matchedCount = 0;
    for (const { day } of days) {
        assertNotAborted(options.signal);
        if (!day) continue;
        const dayRows = await createCollisionScopedQuery(options, availableFields, hasProfileLinks, params)
            .select('id')
            .select(options.caseKnex.raw(`${amount} AS amount_value`))
            .select(options.caseKnex.raw(`${participant} AS participant`))
            .select(options.caseKnex.raw(`${card} AS card`))
            .andWhere('transaction_time', '>=', day)
            .andWhere('transaction_time', '<', `${day}\uffff`)
            .orderByRaw(`${amount} ASC, id ASC`) as Array<{ id: number | string; amount_value: number; participant: string; card: string }>;
        let cluster: typeof dayRows = [];
        const flush = () => {
            const people = new Set(cluster.map(item => toText(item.participant)).filter(Boolean));
            if (people.size >= minPeople) {
                matchedCount += 1;
                if (rows.length <= limit) {
                    const amounts = cluster.map(item => Number(item.amount_value) || 0);
                    const min = Math.min(...amounts);
                    const max = Math.max(...amounts);
                    rows.push({
                        collision_day: day,
                        collision_value: min === max ? min.toFixed(2) : `${min.toFixed(2)}~${max.toFixed(2)}`,
                        involved_people: Array.from(people).join('、'),
                        cards: Array.from(new Set(cluster.map(item => toText(item.card)).filter(Boolean))).join('、'),
                        people_count: people.size,
                        card_count: new Set(cluster.map(item => toText(item.card)).filter(Boolean)).size,
                        transaction_count: cluster.length,
                        total_amount: Number(amounts.reduce((sum, value) => sum + value, 0).toFixed(2)),
                        max_amount: Number(max.toFixed(2)),
                        row_ids: JSON.stringify(cluster.slice(0, DRILLDOWN_LIMIT).map(item => item.id)),
                    });
                }
            }
            cluster = [];
        };
        for (const item of dayRows) {
            const previous = cluster[cluster.length - 1];
            // 金额以分为单位比较，避免浮点误差把差 0.00 的两笔拆开
            if (previous && Math.round((Number(item.amount_value) - Number(previous.amount_value)) * 100) > Math.round(tolerance * 100)) {
                flush();
            }
            cluster.push(item);
        }
        flush();
    }
    return { rows, matchedCount };
}

async function aggregateCollisions(
    options: NativeBankPatternOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Promise<PatternAggregation> {
    const requestedMode = toText(params.mode || 'all');
    const modes: Array<'same_day_location' | 'same_counter' | 'same_day_amount'> = requestedMode === 'all'
        ? ['same_day_location', 'same_counter', 'same_day_amount']
        : [requestedMode as 'same_day_location' | 'same_counter' | 'same_day_amount'];
    const maxRows = options.packageDefinition.manifest.budget.maxResultRows;
    const collected: Array<Record<string, unknown> & { collision_mode: string }> = [];
    let matchedCount = 0;

    for (const mode of modes) {
        assertNotAborted(options.signal);
        const remaining = Math.max(0, maxRows - collected.length);
        const aggregated = await aggregateCollisionMode(
            options,
            availableFields,
            hasProfileLinks,
            params,
            mode,
            remaining,
        );
        matchedCount += aggregated.matchedCount;
        if (remaining > 0) {
            collected.push(...aggregated.rows.slice(0, remaining).map(row => ({ ...row, collision_mode: mode })));
        }
    }

    const rows = collected.map((row, index) => ({
        position: index + 1,
        row: {
            index: index + 1,
            collision_type: row.collision_mode,
            collision_key: `${toText(row.collision_day)} / ${toText(row.collision_value)}`,
            involved_people: toText(row.involved_people),
            people_count: Number(row.people_count || 0),
            cards: toText(row.cards),
            card_count: Number(row.card_count || 0),
            transaction_count: Number(row.transaction_count || 0),
            total_amount: Number(row.total_amount || 0),
            max_amount: Number(row.max_amount || 0),
            collision_day: toText(row.collision_day),
            collision_value: toText(row.collision_value),
            row_ids: typeof row.row_ids === 'string' ? row.row_ids : '[]',
        },
    }));
    return { rows, matchedCount, queries: modes.length };
}

function buildMutualSubjectMaps(
    selection: AnalysisPluginV1Selection,
    ownerByCard: Map<string, string>,
): {
    subjectByCard: Map<string, MutualSubject>;
    uniqueSubjectByName: Map<string, MutualSubject>;
} {
    const selectedCards = new Set(selection.bankCards.map(toText).filter(Boolean));
    const subjectByCard = new Map<string, MutualSubject>();
    selection.subjects.forEach((subject) => {
        const key = toText(subject.id) || toText(subject.name);
        if (!key) return;
        const mapped = { key, label: toText(subject.name) || key };
        for (const card of subject.bankCards || []) {
            const normalizedCard = toText(card);
            if (selectedCards.has(normalizedCard) && !subjectByCard.has(normalizedCard)) {
                subjectByCard.set(normalizedCard, mapped);
            }
        }
    });
    selectedCards.forEach((card) => {
        if (!subjectByCard.has(card)) subjectByCard.set(card, { key: card, label: ownerByCard.get(card) || card });
    });

    const subjectsByName = new Map<string, Map<string, MutualSubject>>();
    subjectByCard.forEach((subject) => {
        if (!subject.label) return;
        if (!subjectsByName.has(subject.label)) subjectsByName.set(subject.label, new Map());
        subjectsByName.get(subject.label)!.set(subject.key, subject);
    });
    const uniqueSubjectByName = new Map<string, MutualSubject>();
    subjectsByName.forEach((subjects, name) => {
        if (subjects.size === 1) uniqueSubjectByName.set(name, subjects.values().next().value as MutualSubject);
    });
    return { subjectByCard, uniqueSubjectByName };
}

async function aggregateMutualTransactions(
    options: NativeBankPatternOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Promise<PatternAggregation> {
    const selectedCards = Array.from(new Set(options.selection.bankCards.map(toText).filter(Boolean)));
    if (!selectedCards.length) return { rows: [], matchedCount: 0, rowsRead: 0, queries: 0 };

    const sourceCard = textExpression(['card_number', 'account'], availableFields);
    const ownerName = textExpression(['account_name'], availableFields);
    const ownerQuery = options.caseKnex('bank_transactions')
        .select(options.caseKnex.raw(`${sourceCard} AS source_card`))
        .select(options.caseKnex.raw(`MIN(${ownerName}) AS owner_name`))
        .where(builder => {
            let hasCondition = false;
            if (availableFields.has('card_number')) {
                builder.whereIn('card_number', selectedCards);
                hasCondition = true;
            }
            if (availableFields.has('account')) {
                if (hasCondition) builder.orWhereIn('account', selectedCards);
                else builder.whereIn('account', selectedCards);
                hasCondition = true;
            }
            if (!hasCondition) builder.whereRaw('1 = 0');
        })
        .groupByRaw(sourceCard);
    const ownerRows = await ownerQuery as unknown as Array<Record<string, unknown>>;
    const ownerByCard = new Map(ownerRows.map(row => [toText(row.source_card), toText(row.owner_name)]));
    const { subjectByCard, uniqueSubjectByName } = buildMutualSubjectMaps(options.selection, ownerByCard);
    const selectedCardSet = new Set(selectedCards);
    const scanSelection: AnalysisPluginV1Selection = { subjects: [], bankCards: selectedCards };
    const scanQueries = buildSystemBankSelectionQueries(
        options.caseKnex,
        'bank_transactions',
        scanSelection,
        availableFields,
        hasProfileLinks,
        true,
    );
    const pairs = new Map<string, MutualPair>();
    let rowsRead = 0;
    let queryCount = 1;

    const applyToPair = (
        source: MutualSubject,
        target: MutualSubject,
        amount: number,
        direction: 'in' | 'out',
        rowId: string | number,
    ): void => {
        const ordered = [source, target].sort((left, right) => left.key.localeCompare(right.key));
        const pairKey = `${ordered[0].key}|${ordered[1].key}`;
        let pair = pairs.get(pairKey);
        if (!pair) {
            pair = {
                subjectA: ordered[0],
                subjectB: ordered[1],
                transactionCount: 0,
                aToBAmount: 0,
                bToAAmount: 0,
                incomeAmount: 0,
                expenseAmount: 0,
                rowIds: [],
            };
            pairs.set(pairKey, pair);
        }
        const fromKey = direction === 'out' ? source.key : target.key;
        pair.transactionCount += 1;
        if (fromKey === pair.subjectA.key) pair.aToBAmount += amount;
        else pair.bToAAmount += amount;
        if (direction === 'out') pair.expenseAmount += amount;
        else pair.incomeAmount += amount;
        if (pair.rowIds.length < DRILLDOWN_LIMIT) pair.rowIds.push(rowId);
    };

    // 双方卡号都在选择范围内时，同一笔转账会在转出方（out）和转入方（in）流水里各出现一次。
    // 转出记录直接计入，同时登记为"镜像候选"；转入记录先暂存，扫描结束后到对方流水里找
    // "金额相同、时间在容差内"的转出记录配对：配上了说明是同一笔，丢弃转入侧；配不上（如调证时段不同）则保留。
    const mirrorOuts = new Map<string, number[]>();
    const pendingIns = new Map<string, Array<{
        source: MutualSubject;
        target: MutualSubject;
        amount: number;
        timeMs: number;
        rowId: string | number;
    }>>();
    const mirrorKey = (fromCard: string, toCard: string, amount: number) => `${fromCard}|${toCard}|${amount.toFixed(2)}`;

    for (const baseQuery of scanQueries) {
        let lastId = 0;
        while (true) {
            assertNotAborted(options.signal);
            const page = await baseQuery.clone()
                .select('id')
                .select(options.caseKnex.raw(`${sourceCard} AS source_card`))
                .select(options.caseKnex.raw(`${textExpression(['opponent_card_number', 'opponent_account'], availableFields)} AS target_card`))
                .select(options.caseKnex.raw(`${textExpression(['opponent_name'], availableFields)} AS target_name`))
                .select(options.caseKnex.raw(`${availableFields.has('amount') ? quoteIdentifier('amount') : '0'} AS raw_amount`))
                .select(options.caseKnex.raw(`${textExpression(['debit_credit_flag', 'transaction_type'], availableFields)} AS direction_flag`))
                .select(options.caseKnex.raw(`${textExpression(['transaction_time'], availableFields)} AS transaction_time`))
                .andWhere('id', '>', lastId)
                .orderBy('id', 'asc')
                .limit(MUTUAL_SCAN_PAGE_SIZE) as unknown as Array<Record<string, unknown>>;
            queryCount += 1;
            if (!page.length) break;
            rowsRead += page.length;

            for (const row of page) {
                const rowSourceCard = toText(row.source_card);
                const source = subjectByCard.get(rowSourceCard);
                const targetCard = toText(row.target_card);
                const targetIsSelectedCard = selectedCardSet.has(targetCard);
                const target = targetIsSelectedCard
                    ? subjectByCard.get(targetCard)
                    : uniqueSubjectByName.get(toText(row.target_name));
                if (!source || !target || source.key === target.key) continue;
                const amount = toAmount(row.raw_amount);
                const direction = transactionDirection(row.direction_flag, row.raw_amount);
                const rowId = row.id as string | number;
                const timeMs = parseLocalTimeMs(row.transaction_time);
                if (targetIsSelectedCard) {
                    if (direction === 'in') {
                        // 转入方流水里的"对方 → 本方"，对应对方流水里"对方卡转出到本方卡"那一条
                        const key = mirrorKey(targetCard, rowSourceCard, amount);
                        if (!pendingIns.has(key)) pendingIns.set(key, []);
                        pendingIns.get(key)!.push({ source, target, amount, timeMs, rowId });
                        continue;
                    }
                    const key = mirrorKey(rowSourceCard, targetCard, amount);
                    if (!mirrorOuts.has(key)) mirrorOuts.set(key, []);
                    mirrorOuts.get(key)!.push(timeMs);
                }
                applyToPair(source, target, amount, direction, rowId);
            }
            lastId = Number(page[page.length - 1].id || lastId);
            options.onProgress?.({
                percent: Math.min(90, 10 + Math.floor(rowsRead / 20_000)),
                message: `已扫描 ${rowsRead.toLocaleString('zh-CN')} 条流水`,
            });
            if (page.length < MUTUAL_SCAN_PAGE_SIZE) break;
        }
    }

    pendingIns.forEach((incomes, key) => {
        const outTimes = mirrorOuts.get(key) || [];
        const timedOuts = outTimes.filter(time => !Number.isNaN(time)).sort((left, right) => left - right);
        const consumed = new Uint8Array(timedOuts.length);
        // 缺少可解析时间的记录只按卡号和金额配对
        let untimedOuts = outTimes.length - timedOuts.length;
        const timedIns = incomes.filter(income => !Number.isNaN(income.timeMs)).sort((left, right) => left.timeMs - right.timeMs);
        const untimedIns = incomes.filter(income => Number.isNaN(income.timeMs));
        const unmatched: typeof incomes = [];
        // 双指针贪心：转入按时间升序，依次配对最早的、仍在容差窗口内的转出。区间配对下这样得到的配对数最多
        let cursor = 0;
        for (const income of timedIns) {
            while (cursor < timedOuts.length && timedOuts[cursor] < income.timeMs - MUTUAL_MIRROR_TOLERANCE_MS) cursor += 1;
            if (cursor < timedOuts.length && timedOuts[cursor] <= income.timeMs + MUTUAL_MIRROR_TOLERANCE_MS) {
                consumed[cursor] = 1;
                cursor += 1;
            } else if (untimedOuts > 0) {
                untimedOuts -= 1;
            } else {
                unmatched.push(income);
            }
        }
        let freeIndex = 0;
        for (const income of untimedIns) {
            if (untimedOuts > 0) {
                untimedOuts -= 1;
                continue;
            }
            while (freeIndex < consumed.length && consumed[freeIndex]) freeIndex += 1;
            if (freeIndex < consumed.length) {
                consumed[freeIndex] = 1;
                continue;
            }
            unmatched.push(income);
        }
        for (const income of unmatched) {
            applyToPair(income.source, income.target, income.amount, 'in', income.rowId);
        }
    });
    pendingIns.clear();
    mirrorOuts.clear();
    pairs.forEach((pair) => {
        pair.rowIds.sort((left, right) => Number(left) - Number(right));
    });

    const minDegree = Math.max(1, Number(params.minDegree || 1));
    const matched = Array.from(pairs.values())
        .filter(pair => pair.transactionCount >= minDegree)
        .sort((left, right) => right.transactionCount - left.transactionCount
            || left.subjectA.key.localeCompare(right.subjectA.key)
            || left.subjectB.key.localeCompare(right.subjectB.key));
    const matchedCount = matched.length;
    const maxRows = options.packageDefinition.manifest.budget.maxResultRows;
    const rows = matched.slice(0, maxRows).map((pair, index) => ({
        position: index + 1,
        row: {
            subject_a_key: pair.subjectA.key,
            subject_a: pair.subjectA.label,
            subject_b_key: pair.subjectB.key,
            subject_b: pair.subjectB.label,
            transaction_count: pair.transactionCount,
            a_to_b_amount: Number(pair.aToBAmount.toFixed(2)),
            b_to_a_amount: Number(pair.bToAAmount.toFixed(2)),
            income_amount: Number(pair.incomeAmount.toFixed(2)),
            expense_amount: Number(pair.expenseAmount.toFixed(2)),
            row_ids: JSON.stringify(pair.rowIds),
        },
    }));
    pairs.clear();
    matched.length = 0;
    return { rows, matchedCount, rowsRead, queries: queryCount };
}

function aggregateRows(
    options: NativeBankPatternOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Promise<PatternAggregation> {
    if (options.pluginId === 'account_appear_disappear') {
        return aggregateAccountChanges(options, availableFields, hasProfileLinks, params);
    }
    if (options.pluginId === 'multi_person_fund_collision') {
        return aggregateCollisions(options, availableFields, hasProfileLinks, params);
    }
    if (options.pluginId === 'com.sjfx.system.fast-pass') {
        return aggregateFastPass(options, availableFields, hasProfileLinks, params);
    }
    if (options.pluginId === 'com.sjfx.system.large-amount') {
        return aggregateLargeAmounts(options, availableFields, hasProfileLinks, params);
    }
    return aggregateMutualTransactions(options, availableFields, hasProfileLinks, params);
}

function parseEmbeddedRowIds(row: Record<string, unknown>): Array<string | number> {
    const value = row.row_ids;
    if (Array.isArray(value)) return value.slice(0, DRILLDOWN_LIMIT) as Array<string | number>;
    if (typeof value !== 'string' || !value) return [];
    try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed.slice(0, DRILLDOWN_LIMIT) : [];
    } catch {
        return [];
    }
}

function applyDrilldownPredicate(
    query: Knex.QueryBuilder,
    pluginId: NativeBankPatternPluginId,
    row: Record<string, unknown>,
    availableFields: Set<string>,
    params: Record<string, unknown>,
): void {
    const account = textExpression(['card_number', 'account'], availableFields);
    if (pluginId === 'account_appear_disappear') {
        query.andWhereRaw(`${account} = ?`, [toText(row.card_number)]);
        return;
    }
    if (pluginId === 'com.sjfx.system.fast-pass') {
        query.andWhereRaw(`${account} = ?`, [toText(row.card_number)]);
        if (availableFields.has('transaction_time')) {
            query.andWhereRaw('SUBSTR(??, 1, 10) = ?', ['transaction_time', toText(row.date)]);
        }
        return;
    }
    if (pluginId === 'com.sjfx.system.large-amount') {
        query.andWhere('id', Number(row.row_id));
        return;
    }
    if (pluginId === 'multi_person_fund_collision') {
        const mode = toText(row.collision_type);
        if (availableFields.has('transaction_time')) {
            query.andWhereRaw('SUBSTR(??, 1, 10) = ?', ['transaction_time', toText(row.collision_day)]);
        }
        if (mode === 'same_day_amount') {
            const tolerance = Math.max(1, Number(params.amountTolerance || 1));
            query.andWhereRaw(`CAST(ROUND((${amountExpression(availableFields)}) / ?) AS INTEGER) = ?`, [
                tolerance,
                Number(row.collision_value),
            ]);
        } else {
            query.andWhereRaw(`${textExpression(['trading_outlet', 'branch_name', 'teller_code', 'terminal_number'], availableFields)} = ?`, [
                toText(row.collision_value),
            ]);
        }
    }
}

export async function runSystemBankPatternQuery(
    options: NativeBankPatternOptions,
): Promise<AnalysisPluginV1PackageRunResult> {
    const startedAt = Date.now();
    assertNotAborted(options.signal);
    validateAnalysisPluginV1Selection(options.packageDefinition, options.selection);
    const paramsResult = resolveAnalysisPluginV1Params(options.packageDefinition.manifest.params, options.params || {});
    if (!paramsResult.success) throw new Error(`Invalid analysis plugin parameters: ${paramsResult.errors.join('; ')}`);
    const params = paramsResult.values;
    const columnInfo = await options.caseKnex('bank_transactions').columnInfo();
    const availableFields = new Set(Object.keys(columnInfo));
    const hasProfileLinks = await options.caseKnex.schema.hasTable('profile_data_links');
    await ensureResultTable(options.caseKnex);
    const cleanup = async () => {
        await options.caseKnex(RESULT_TABLE).where('execution_id', options.executionId).delete();
    };
    await cleanup();

    options.onProgress?.({ percent: 5, message: '正在执行数据库分析' });
    try {
        let sourceCount = 0;
        if (options.pluginId !== 'mutual_transaction') {
            const sourceCountRow = await createScopedQuery(options, availableFields, hasProfileLinks)
                .count<{ count: number | string }>({ count: 'id' })
                .first();
            sourceCount = Number(sourceCountRow?.count || 0);
        }
        const aggregated = await aggregateRows(options, availableFields, hasProfileLinks, params);
        assertNotAborted(options.signal);
        if (aggregated.rowsRead !== undefined) sourceCount = aggregated.rowsRead;
        const createdAt = Date.now();
        for (let index = 0; index < aggregated.rows.length; index += RESULT_FLUSH_SIZE) {
            assertNotAborted(options.signal);
            const chunk = aggregated.rows.slice(index, index + RESULT_FLUSH_SIZE).map(item => ({
                execution_id: options.executionId,
                position: item.position,
                row_json: JSON.stringify(item.row),
                created_at: createdAt,
            }));
            if (chunk.length) await options.caseKnex.batchInsert(RESULT_TABLE, chunk, RESULT_INSERT_BATCH_SIZE);
        }
        const materializedCount = options.pluginId === 'com.sjfx.system.large-amount'
            ? Math.min(aggregated.matchedCount, options.packageDefinition.manifest.budget.maxResultRows)
            : aggregated.rows.length;
        aggregated.rows.length = 0;

        const datasetId = `query:${options.executionId}:results`;
        const drilldownDatasetId = `query:${options.executionId}:transactions`;
        const provider: AnalysisPluginV1DatasetProvider = {
            definition: {
                name: 'results',
                label: '分析结果',
                columns: RESULT_COLUMNS[options.pluginId].map(column => ({ ...column })),
            },
            getPage: async (cursorValue, limit) => {
                assertNotAborted(options.signal);
                if (options.pluginId === 'com.sjfx.system.large-amount') {
                    const page = await getLargeAmountPage(
                        options,
                        availableFields,
                        hasProfileLinks,
                        params,
                        cursorValue,
                        limit,
                    );
                    return {
                        rows: page.rows.map(row => ({
                            ...row,
                            drilldown_dataset_id: drilldownDatasetId,
                            drilldown_cursor: encodeCursor({ row }),
                        })),
                        nextCursor: page.nextCursor,
                    };
                }
                const cursor = decodeCursor(cursorValue);
                const lastPosition = Number(cursor?.position || 0);
                const stored = await options.caseKnex(RESULT_TABLE)
                    .select('position', 'row_json')
                    .where('execution_id', options.executionId)
                    .andWhere('position', '>', lastPosition)
                    .orderBy('position', 'asc')
                    .limit(limit + 1) as Array<{ position: number; row_json: string }>;
                const hasNextPage = stored.length > limit;
                const pageRows = stored.slice(0, limit);
                const rows = pageRows.map((item) => {
                    const row = JSON.parse(item.row_json) as ResultRow;
                    return {
                        ...row,
                        drilldown_dataset_id: drilldownDatasetId,
                        drilldown_cursor: encodeCursor({ row }),
                    };
                });
                const last = pageRows[pageRows.length - 1];
                return {
                    rows,
                    nextCursor: hasNextPage && last ? encodeCursor({ position: last.position }) : null,
                };
            },
        };
        const drilldownProvider: AnalysisPluginV1DatasetProvider = {
            definition: {
                name: 'transactions',
                label: '关联流水',
                columns: [{ key: 'row_id', label: '流水ID', type: 'number' }],
            },
            getPage: async (cursorValue, limit) => {
                assertNotAborted(options.signal);
                const cursor = decodeCursor(cursorValue);
                const row = cursor?.row;
                if (!row || typeof row !== 'object' || Array.isArray(row)) return { rows: [], nextCursor: null };
                const resultRow = row as Record<string, unknown>;
                const embeddedIds = parseEmbeddedRowIds(resultRow);
                if (embeddedIds.length) {
                    return { rows: embeddedIds.map(rowId => ({ row_id: rowId })), nextCursor: null };
                }
                const query = (options.pluginId === 'multi_person_fund_collision'
                    ? createCollisionScopedQuery(options, availableFields, hasProfileLinks, params)
                    : createScopedQuery(options, availableFields, hasProfileLinks)).select('id');
                applyDrilldownPredicate(query, options.pluginId, resultRow, availableFields, params);
                const ids = await query.orderBy('id', 'asc').limit(Math.min(limit, DRILLDOWN_LIMIT)) as Array<{ id: number | string }>;
                return { rows: ids.map(item => ({ row_id: item.id })), nextCursor: null };
            },
        };

        options.onProgress?.({ percent: 100, message: '数据库分析完成' });
        return {
            result: {
                summary: {
                    matchedCount: aggregated.matchedCount,
                    materializedCount,
                    truncated: aggregated.matchedCount > materializedCount,
                    executionMode: 'native-bank-pattern-materialized',
                },
                datasets: [{ datasetId, name: 'results', label: '分析结果' }],
            },
            usage: {
                queries: (aggregated.queries || 1) + 3,
                rowsRead: sourceCount,
                resultRows: materializedCount,
                tempStorageBytes: 0,
                datasetsCreated: 1,
                durationMs: Date.now() - startedAt,
            },
            temporaryDatasets: {},
            datasetProviders: { [datasetId]: provider, [drilldownDatasetId]: drilldownProvider },
            resultArtifact: options.resultArtifact,
            cleanup,
        };
    } catch (error) {
        await cleanup();
        throw error;
    }
}
