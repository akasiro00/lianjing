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
import { resolveSystemBankSelectionValues } from './systemBankQueryScope';
import { loadOwnAccountGroups, shouldExcludeOwnTransfers } from './ownAccountGroups';

type FundFlowPairPluginId = 'short_time_income_expense' | 'fund_trace';

interface FundFlowPairQueryOptions {
    caseKnex: Knex;
    executionId: string;
    pluginId: FundFlowPairPluginId;
    packageDefinition: AnalysisPluginV1Package;
    resultArtifact: CompiledAnalysisResultVue;
    selection: AnalysisPluginV1Selection;
    params?: Record<string, unknown>;
    signal?: AbortSignal;
    onProgress?: (progress: { percent: number; message?: string }) => void;
}

interface ScanCursor {
    lastId: number;
    lastTime: string;
}

/**
 * 一笔收入及其分摊情况（审查报告 M-5）。
 * 支出按时间顺序处理，从时间最近、仍有余额的收入里扣减；一笔收入可以被多笔支出分摊，累计不超过收入金额。
 * 这样同一笔收入不会被多笔支出重复计全额，拆分转出（10 万进、3 笔 3.4 万出）也能识别。
 */
interface OpenIncome {
    row: Record<string, unknown>;
    amount: number;
    at: number;
    remaining: number;
    allocated: number;
    expenses: Array<{ row: Record<string, unknown>; at: number; amount: number }>;
    expenseCount: number;
}

interface CardIncomes {
    /** 按时间顺序排列的窗口内收入，start 之前的已移出窗口 */
    rows: OpenIncome[];
    start: number;
    /** 仍有余额的收入，栈顶是最近的一笔 */
    available: OpenIncome[];
    availableSum: number;
}

const MAX_EXPENSES_PER_INCOME = 200;
/** 一笔收入最多分摊给几笔支出（拆分转出通常是几笔，不会是几十笔零钱） */
const MAX_SPLITS_PER_INCOME = 5;
/** 每笔支出最多往前看多少笔候选收入，防止稠密数据下退化成 O(n²) */
const MAX_CANDIDATE_SCAN = 64;

const SCAN_PAGE_SIZE = 5_000;
const RESULT_FLUSH_SIZE = 5_000;
const RESULT_INSERT_BATCH_SIZE = 250;
const RESULT_TABLE = 'analysis_fund_flow_pair_results';
const STALE_RESULT_AGE_MS = 24 * 60 * 60 * 1_000;
const resultTableReady = new WeakMap<Knex, Promise<void>>();
const SOURCE_FIELDS = [
    'id', 'transaction_time', 'amount', 'account_name', 'account', 'card_number',
    'debit_credit_flag', 'transaction_type', 'opponent_name', 'opponent_account', 'opponent_card_number',
] as const;

const SHORT_TIME_COLUMNS = [
    { key: 'index', label: '序号', type: 'number' },
    { key: 'card_number', label: '卡号/账号', type: 'text' },
    { key: 'income_time', label: '收入时间', type: 'datetime' },
    { key: 'income_opponent', label: '收入对手', type: 'text' },
    { key: 'income_amount', label: '收入金额', type: 'currency' },
    { key: 'expense_time', label: '支出时间', type: 'datetime' },
    { key: 'expense_opponent', label: '支出去向', type: 'text' },
    { key: 'expense_amount', label: '支出金额', type: 'currency' },
    { key: 'time_diff_minutes', label: '时间差（分钟）', type: 'number' },
    { key: 'ratio', label: '覆盖率（已分摊支出/收入）', type: 'number' },
    { key: 'row_ids', label: '流水ID列表', type: 'text' },
] as const;

const FUND_TRACE_COLUMNS = [
    { key: 'index', label: '序号', type: 'number' },
    { key: 'source', label: '上游来源', type: 'text' },
    { key: 'via_account', label: '中转账户', type: 'text' },
    { key: 'target', label: '下游去向', type: 'text' },
    { key: 'path_text', label: '资金路径', type: 'text' },
    { key: 'in_amount', label: '流入金额', type: 'currency' },
    { key: 'out_amount', label: '流出金额', type: 'currency' },
    { key: 'in_time', label: '流入时间', type: 'datetime' },
    { key: 'out_time', label: '流出时间', type: 'datetime' },
    { key: 'time_gap', label: '时间间隔', type: 'text' },
    { key: 'ratio', label: '覆盖率（已分摊支出/收入）', type: 'number' },
    { key: 'depth', label: '层级', type: 'number' },
    { key: 'confidence', label: '置信度', type: 'number' },
    { key: 'row_ids', label: '流水ID列表', type: 'text' },
] as const;

function toText(value: unknown): string {
    return value === null || value === undefined ? '' : String(value).trim();
}

function toAmount(value: unknown): number {
    const parsed = Number(String(value ?? '').replace(/,/g, ''));
    return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
}

function toTimestamp(value: unknown): number {
    const source = toText(value);
    if (!source) return 0;
    // 带 T 的 ISO 格式不能做 '-'→'/' 替换（会产生 Invalid Date 而静默丢行），与 systemFinancialClueQuery 保持一致
    const parsed = new Date(source.includes('T') ? source : source.replace(/-/g, '/')).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
}

function direction(row: Record<string, unknown>): 'in' | 'out' {
    return transactionDirectionOrDefault(row.debit_credit_flag || row.transaction_type, row.amount);
}

function assertNotAborted(signal?: AbortSignal): void {
    if (!signal?.aborted) return;
    throw signal.reason instanceof Error ? signal.reason : new Error('Analysis execution cancelled');
}

/** 同一秒内先处理收入再处理支出：秒级流水里同秒进出视为同时发生，不依赖 id 先后 */
function compareRows(left: Record<string, unknown>, right: Record<string, unknown>): number {
    const timeCompared = toText(left.transaction_time).localeCompare(toText(right.transaction_time));
    if (timeCompared) return timeCompared;
    const leftOrder = direction(left) === 'in' ? 0 : 1;
    const rightOrder = direction(right) === 'in' ? 0 : 1;
    return leftOrder - rightOrder || Number(left.id) - Number(right.id);
}

function createCardIncomes(): CardIncomes {
    return { rows: [], start: 0, available: [], availableSum: 0 };
}

/** 把早于 earliest 的收入移出窗口，交给 onClosed 输出结果 */
function closeExpiredIncomes(card: CardIncomes, earliest: number, onClosed: (income: OpenIncome) => void): void {
    while (card.start < card.rows.length && card.rows[card.start].at < earliest) {
        const income = card.rows[card.start];
        if (income.remaining > 0) card.availableSum -= income.remaining;
        income.remaining = 0;
        card.start += 1;
        onClosed(income);
    }
    // 栈里已移出窗口的收入在栈底，余额已清零，弹出时会被跳过
    if (card.start > 1_000 && card.start * 2 > card.rows.length) {
        card.rows = card.rows.slice(card.start);
        card.start = 0;
        card.available = card.available.filter(income => income.remaining > 0);
    }
    if (card.availableSum < 1e-6) card.availableSum = 0;
}

/**
 * 支出只从一笔收入里扣：从最近的收入往前找第一笔"剩余余额 × maxRatio + 金额容差 ≥ 支出"且分摊笔数未满的收入。
 * 不让一笔支出合并多笔收入，也不让一笔收入被零碎的小额支出凑满：
 * 否则 1 万收入可被当成 100 万支出的来源，或一笔大额收入被几十笔零钱"覆盖"，都会制造假命中。
 */
function allocateExpense(
    card: CardIncomes,
    expense: { row: Record<string, unknown>; at: number; amount: number },
    maxRatio: number,
    amountTolerance: number,
): boolean {
    if (expense.amount <= 0 || card.availableSum <= 0) return false;
    // 栈顶已用完或分摊笔数已满的收入不会再被选中，先弹出
    while (card.available.length > 0) {
        const top = card.available[card.available.length - 1];
        if (top.remaining > 0 && top.expenseCount < MAX_SPLITS_PER_INCOME) break;
        card.available.pop();
    }
    const lowest = Math.max(0, card.available.length - MAX_CANDIDATE_SCAN);
    for (let index = card.available.length - 1; index >= lowest; index -= 1) {
        const income = card.available[index];
        if (income.remaining <= 0 || income.expenseCount >= MAX_SPLITS_PER_INCOME) continue;
        if (income.remaining * maxRatio + amountTolerance < expense.amount) continue;
        const take = Math.min(income.remaining, expense.amount);
        income.remaining -= take;
        income.allocated += take;
        card.availableSum -= take;
        income.expenseCount += 1;
        if (income.expenses.length < MAX_EXPENSES_PER_INCOME) {
            income.expenses.push({ row: expense.row, at: expense.at, amount: take });
        }
        if (income.remaining <= 1e-9) income.remaining = 0;
        if (card.availableSum < 1e-6) card.availableSum = 0;
        return true;
    }
    return false;
}

/** 覆盖率 = 已分摊支出 / 收入金额；达到 minRatio（考虑金额容差）才算命中 */
function isMatchedIncome(income: OpenIncome, minRatio: number, amountTolerance: number): boolean {
    if (income.allocated <= 0 || income.amount <= 0) return false;
    return income.allocated / income.amount >= minRatio
        || (amountTolerance > 0 && income.amount - income.allocated <= amountTolerance);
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
                    table.index(['execution_id', 'position'], 'idx_fund_flow_pair_result_page');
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

function applyCursor(query: Knex.QueryBuilder, cursor: ScanCursor | null): void {
    if (!cursor) return;
    query.andWhere(builder => builder
        .where('transaction_time', '>', cursor.lastTime)
        .orWhere(sameTime => sameTime
            .where('transaction_time', cursor.lastTime)
            .andWhere('id', '>', cursor.lastId)));
}

function encodeOffset(offset: number): string {
    return Buffer.from(JSON.stringify({ offset }), 'utf8').toString('base64url');
}

function decodeOffset(value: string | null): number {
    if (!value) return 0;
    try {
        const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as { offset?: unknown };
        if (!Number.isInteger(parsed.offset) || Number(parsed.offset) < 0) throw new Error('invalid offset');
        return Number(parsed.offset);
    } catch (error) {
        throw new Error(`Invalid fund-flow result cursor: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function rowId(row: Record<string, unknown>): string | number {
    return typeof row.id === 'string' || typeof row.id === 'number' ? row.id : toText(row.id);
}

export async function runSystemFundFlowPairQuery(
    options: FundFlowPairQueryOptions,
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
    const availableFields = new Set(Object.keys(columnInfo));
    for (const field of ['id', 'transaction_time', 'amount']) {
        if (!availableFields.has(field)) throw new Error(`Required bank field is unavailable: ${field}`);
    }
    if (!availableFields.has('card_number') && !availableFields.has('account')) {
        throw new Error('Required bank identity field is unavailable: card_number/account');
    }

    const hasProfileLinks = await options.caseKnex.schema.hasTable('profile_data_links');
    const { bankCards, profileIds } = resolveSystemBankSelectionValues(options.selection);
    const hasCardSource = availableFields.has('card_number') && bankCards.length > 0;
    let hasAccountSource = availableFields.has('account') && bankCards.length > 0;
    let hasProfileSource = hasProfileLinks && profileIds.length > 0;
    let preflightQueries = 0;
    if (hasCardSource && hasAccountSource) {
        const accountOnly = await options.caseKnex(tableName)
            .select('id')
            .whereIn('account', bankCards)
            .andWhere(builder => builder
                .whereNull('card_number')
                .orWhereNotIn('card_number', bankCards))
            .first();
        preflightQueries += 1;
        hasAccountSource = Boolean(accountOnly);
    }
    if (hasProfileSource && (hasCardSource || hasAccountSource)) {
        const linkedRows = options.caseKnex('profile_data_links')
            .select('source_id')
            .where('source_table', tableName)
            .whereIn('profile_id', profileIds);
        const profileOnlyQuery = options.caseKnex(tableName).select('id').whereIn('id', linkedRows);
        if (hasCardSource) {
            profileOnlyQuery.andWhere(builder => builder
                .whereNull('card_number')
                .orWhereNotIn('card_number', bankCards));
        }
        if (hasAccountSource) {
            profileOnlyQuery.andWhere(builder => builder
                .whereNull('account')
                .orWhereNotIn('account', bankCards));
        }
        const profileOnly = await profileOnlyQuery.first();
        preflightQueries += 1;
        hasProfileSource = Boolean(profileOnly);
    }
    const buildPageQueries = (): Knex.QueryBuilder[] => {
        const pageQueries: Knex.QueryBuilder[] = [];
        if (hasCardSource) pageQueries.push(options.caseKnex(tableName).whereIn('card_number', bankCards));
        if (hasAccountSource) pageQueries.push(options.caseKnex(tableName).whereIn('account', bankCards));
        if (hasProfileSource) {
            pageQueries.push(options.caseKnex(tableName).whereIn('id', options.caseKnex('profile_data_links')
                .select('source_id')
                .where('source_table', tableName)
                .whereIn('profile_id', profileIds)));
        }
        if (pageQueries.length === 0) pageQueries.push(options.caseKnex(tableName).whereRaw('1 = 0'));
        return pageQueries;
    };
    const minAmount = Math.max(0, Number(paramsResult.values.minAmount || 0));
    const windowMs = Math.max(1, Number(paramsResult.values.windowHours || 24)) * 3_600_000;
    const minRatio = Math.max(0, Number(paramsResult.values.minRatio || 0.8));
    const maxRatio = Math.max(minRatio, Number(paramsResult.values.maxRatio || 1.2));
    const selectedFields = SOURCE_FIELDS.filter(field => availableFields.has(field));
    const ownGroups = shouldExcludeOwnTransfers(paramsResult.values) ? await loadOwnAccountGroups(options.caseKnex) : null;
    let excludedOwnTransfers = 0;
    const maxResultRows = options.packageDefinition.manifest.budget.maxResultRows;
    let cursor: ScanCursor | null = null;
    let hasNextPage = true;
    let queries = preflightQueries;
    let rowsRead = 0;
    let matchedCount = 0;
    let materializedRows = 0;
    const createdAt = Date.now();
    const amountTolerance = Math.max(0, Number(paramsResult.values.amountTolerance || 0));
    const incomesByCard = new Map<string, CardIncomes>();
    const pendingRows: Array<{
        execution_id: string;
        position: number;
        row_json: string;
        created_at: number;
    }> = [];
    /** 收入移出窗口（或扫描结束）时输出：每笔命中的收入一行，列出分摊到它的支出 */
    const emitIncome = (income: OpenIncome) => {
        if (!isMatchedIncome(income, minRatio, amountTolerance)) return;
        matchedCount += 1;
        if (materializedRows >= maxResultRows) return;
        const card = toText(income.row.card_number || income.row.account);
        const first = income.expenses[0];
        const last = income.expenses[income.expenses.length - 1];
        const gap = Math.max(0, first.at - income.at);
        const coverage = income.allocated / income.amount;
        const incomeOpponent = toText(income.row.opponent_name || income.row.opponent_account);
        const opponents = Array.from(new Set(income.expenses
            .map(item => toText(item.row.opponent_name || item.row.opponent_account))
            .filter(Boolean)));
        const expenseOpponent = opponents.slice(0, 3).join('、')
            + (income.expenseCount > 1 ? `（共${income.expenseCount}笔）` : '');
        const ids = JSON.stringify([rowId(income.row), ...income.expenses.map(item => rowId(item.row))]);
        const position = materializedRows + 1;
        let resultRow: Record<string, string | number | boolean | null>;
        if (options.pluginId === 'fund_trace') {
            const accountName = toText(income.row.account_name);
            const viaAccount = accountName ? `${accountName} / ${card}` : card;
            resultRow = {
                index: position,
                source: incomeOpponent,
                via_account: viaAccount,
                target: expenseOpponent,
                path_text: `${incomeOpponent} -> ${accountName || card} -> ${expenseOpponent}`,
                in_amount: Number(income.amount.toFixed(2)),
                out_amount: Number(income.allocated.toFixed(2)),
                in_time: toText(income.row.transaction_time),
                out_time: income.expenseCount > 1
                    ? `${toText(first.row.transaction_time)} 至 ${toText(last.row.transaction_time)}`
                    : toText(first.row.transaction_time),
                time_gap: `${Math.round(gap / 60_000)}分钟`,
                ratio: Number(coverage.toFixed(2)),
                depth: 1,
                confidence: Math.max(0, Math.min(100, Math.round(coverage * 100))),
                row_ids: ids,
            };
        } else {
            resultRow = {
                index: position,
                card_number: card,
                income_time: toText(income.row.transaction_time),
                income_opponent: incomeOpponent,
                income_amount: Number(income.amount.toFixed(2)),
                expense_time: toText(first.row.transaction_time),
                expense_opponent: expenseOpponent,
                expense_amount: Number(income.allocated.toFixed(2)),
                time_diff_minutes: Math.round(gap / 60_000),
                ratio: Number(coverage.toFixed(2)),
                row_ids: ids,
            };
        }
        materializedRows += 1;
        pendingRows.push({
            execution_id: options.executionId,
            position,
            row_json: JSON.stringify(resultRow),
            created_at: createdAt,
        });
    };

    await ensureResultTable(options.caseKnex);
    const cleanup = async () => {
        await options.caseKnex(RESULT_TABLE).where('execution_id', options.executionId).delete();
    };
    await cleanup();
    const flushPendingRows = async () => {
        if (pendingRows.length === 0) return;
        const rows = pendingRows.splice(0, pendingRows.length);
        await options.caseKnex.batchInsert(RESULT_TABLE, rows, RESULT_INSERT_BATCH_SIZE);
    };

    try {
        options.onProgress?.({ percent: 5, message: '正在扫描候选流水' });
        while (hasNextPage) {
            assertNotAborted(options.signal);
            const sourcePages = await Promise.all(buildPageQueries().map(async (query) => {
                query.select(selectedFields)
                    .whereNotNull('transaction_time')
                    .andWhereRaw('ABS(CAST(?? AS REAL)) >= ?', ['amount', minAmount]);
                applyCursor(query, cursor);
                return await query
                    .orderBy('transaction_time', 'asc')
                    .orderBy('id', 'asc')
                    .limit(SCAN_PAGE_SIZE + 1) as unknown as Array<Record<string, unknown>>;
            }));
            queries += sourcePages.length;
            const rowsById = new Map<string, Record<string, unknown>>();
            sourcePages.flat().forEach(row => rowsById.set(`${typeof row.id}:${String(row.id)}`, row));
            const mergedRows = Array.from(rowsById.values()).sort(compareRows);
            hasNextPage = mergedRows.length > SCAN_PAGE_SIZE
                || sourcePages.some(rows => rows.length > SCAN_PAGE_SIZE);
            const pageRows = mergedRows.slice(0, SCAN_PAGE_SIZE);
            if (pageRows.length === 0) break;
            rowsRead += pageRows.length;

            for (const row of pageRows) {
                const card = toText(row.card_number || row.account);
                const at = toTimestamp(row.transaction_time);
                const amount = toAmount(row.amount);
                if (!card || !at) continue;
                // 本人卡之间的互转不是资金流入流出（审查报告 M-4）
                if (ownGroups?.isSelfTransfer(row)) {
                    excludedOwnTransfers += 1;
                    continue;
                }
                const cardIncomes = incomesByCard.get(card) || createCardIncomes();
                incomesByCard.set(card, cardIncomes);
                closeExpiredIncomes(cardIncomes, at - windowMs, emitIncome);
                if (direction(row) === 'in') {
                    if (amount <= 0) continue;
                    const income: OpenIncome = { row, amount, at, remaining: amount, allocated: 0, expenses: [], expenseCount: 0 };
                    cardIncomes.rows.push(income);
                    cardIncomes.available.push(income);
                    cardIncomes.availableSum += amount;
                    continue;
                }
                allocateExpense(cardIncomes, { row, at, amount }, maxRatio, amountTolerance);
                if (pendingRows.length >= RESULT_FLUSH_SIZE) await flushPendingRows();
            }

            const lastRow = pageRows[pageRows.length - 1];
            cursor = {
                lastId: Number(lastRow.id),
                lastTime: toText(lastRow.transaction_time),
            };
            options.onProgress?.({
                percent: Math.min(95, 5 + Math.floor(rowsRead / 10_000)),
                message: `已扫描 ${rowsRead.toLocaleString('zh-CN')} 条流水`,
            });
        }
        for (const cardIncomes of incomesByCard.values()) {
            closeExpiredIncomes(cardIncomes, Number.POSITIVE_INFINITY, emitIncome);
        }
        incomesByCard.clear();
        await flushPendingRows();

        const datasetId = `query:${options.executionId}:results`;
        const provider: AnalysisPluginV1DatasetProvider = {
            definition: {
                name: 'results',
                label: '分析结果',
                columns: (options.pluginId === 'fund_trace' ? FUND_TRACE_COLUMNS : SHORT_TIME_COLUMNS)
                    .map(column => ({ ...column })),
            },
            getPage: async (cursorValue, limit) => {
                assertNotAborted(options.signal);
                const position = decodeOffset(cursorValue);
                const stored = await options.caseKnex(RESULT_TABLE)
                    .select('position', 'row_json')
                    .where('execution_id', options.executionId)
                    .andWhere('position', '>', position)
                    .orderBy('position', 'asc')
                    .limit(limit + 1) as Array<{ position: number; row_json: string }>;
                const hasNextPage = stored.length > limit;
                const pageRows = stored.slice(0, limit);
                const last = pageRows[pageRows.length - 1];
                return {
                    rows: pageRows.map(item => JSON.parse(item.row_json) as Record<string, string | number | boolean | null>),
                    nextCursor: hasNextPage && last ? encodeOffset(last.position) : null,
                };
            },
        };

        options.onProgress?.({ percent: 100, message: '分析完成' });
        return {
            result: {
                summary: {
                    matchedCount,
                    executionMode: 'native-window-keyset',
                    truncated: matchedCount > materializedRows,
                    materializedCount: materializedRows,
                    ...(ownGroups ? { excludedOwnTransfers } : {}),
                },
                datasets: [{ datasetId, name: 'results', label: '分析结果' }],
            },
            usage: {
                queries,
                rowsRead,
                resultRows: materializedRows,
                tempStorageBytes: 0,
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
