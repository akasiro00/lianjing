import type { Knex } from 'knex';

import { resolveAnalysisPluginV1Params } from '../../../common/analysisPluginV1';
import { resolveTransactionDirection } from '../../../common/transactionDirection';
import type { AnalysisPluginV1DatasetProvider } from './analysisPluginV1DatasetProvider';
import {
    validateAnalysisPluginV1Selection,
    type AnalysisPluginV1PackageRunResult,
    type AnalysisPluginV1Selection,
} from './analysisPluginV1PackageRunner';
import { resolveSystemBankSelectionValues } from './systemBankQueryScope';
import { loadOwnAccountGroups, shouldExcludeOwnTransfers } from './ownAccountGroups';

type FinancialCluePluginId = 'lending_interest_analysis' | 'shareholder_dividend_analysis';
type OutputRow = Record<string, string | number | boolean | null>;

interface FinancialClueQueryOptions {
    caseKnex: Knex;
    executionId: string;
    pluginId: FinancialCluePluginId;
    packageDefinition: Parameters<typeof validateAnalysisPluginV1Selection>[0];
    resultArtifact: AnalysisPluginV1PackageRunResult['resultArtifact'];
    selection: AnalysisPluginV1Selection;
    params?: Record<string, unknown>;
    signal?: AbortSignal;
    onProgress?: (progress: { percent: number; message?: string }) => void;
}

interface ScanCursor {
    time: string;
    id: number;
}

interface LendingState {
    borrower: string;
    borrowerGroupLabel: string;
    firstPrincipalMs: number;
    pendingPrincipalCount: number;
    pendingPrincipalAmount: number;
    pendingPrincipalLastMs: number;
    pendingPrincipalIds: Array<string | number>;
    pendingLenderNames: Set<string>;
    pendingPrincipalCards: Set<string>;
    pendingPrincipalOpponentAccounts: Set<string>;
    eligiblePrincipalCount: number;
    eligiblePrincipalAmount: number;
    eligiblePrincipalLastMs: number;
    eligiblePrincipalIds: Array<string | number>;
    lenderNames: Set<string>;
    principalCards: Set<string>;
    principalOpponentAccounts: Set<string>;
    repaymentCount: number;
    repaymentAmount: number;
    firstRepaymentMs: number;
    lastRepaymentMs: number;
    repaymentIds: Array<string | number>;
    repaymentNames: Set<string>;
    repaymentCards: Set<string>;
    repaymentOpponentAccounts: Set<string>;
    borrowerNames: Set<string>;
    borrowerAccounts: Set<string>;
    keywords: Set<string>;
    periodicCount: number;
    periodicAmount: number;
    periodicIntervalSum: number;
    periodicIntervalMin: number;
    periodicIntervalMax: number;
    periodicLastMs: number;
}

interface SourceEvidence {
    at: number;
    amount: number;
    name: string;
    content: string;
    rowId: string | number;
}

interface DividendCluster {
    source: string;
    sourceAccount: string;
    startDay: number;
    endDay: number;
    firstTime: string;
    lastTime: string;
    transactionCount: number;
    totalAmount: number;
    minRecipientAmount: number;
    maxRecipientAmount: number;
    recipientAmounts: Map<string, number>;
    selectedRecipients: Set<string>;
    contents: Set<string>;
    rowIds: Array<string | number>;
    sourceEvidence: SourceEvidence[];
    cashClueCount: number;
    cashClueAmount: number;
}

interface FinancialAggregation {
    rows: OutputRow[];
    matchedCount: number;
    rowsRead: number;
    queries: number;
    /** 达到对手分组上限时的上限值 */
    groupLimitReached?: number;
    /** 按"排除本人账户互转"跳过的流水笔数 */
    excludedOwnTransfers?: number;
}

const DAY_MS = 24 * 60 * 60 * 1_000;
const SCAN_PAGE_SIZE = 20_000;
const RESULT_TABLE = 'analysis_financial_clue_results';
const RESULT_INSERT_BATCH_SIZE = 250;
const RESULT_FLUSH_SIZE = 5_000;
const STALE_RESULT_AGE_MS = 24 * 60 * 60 * 1_000;
const MAX_EMBEDDED_ROW_IDS = 200;
const MAX_SET_VALUES = 100;
// 放贷吃息按对手户名建聚合状态的数量上限（每份状态含十余个 Set，无上限会在高基数对手下内存失控）
const MAX_LENDING_GROUPS = 50_000;
const resultTableReady = new WeakMap<Knex, Promise<void>>();

const LENDING_KEYWORDS = ['借款', '还款', '利息', '周转', '过桥', '垫资', '备用金', '往来款'];
const INTEREST_KEYWORDS = ['服务费', '咨询费', '顾问费', '辛苦费', '好处费', '茶水费', '返点', '收益', '分成', '利润'];
const DISGUISE_KEYWORDS = ['工资', '奖金', '报销', '劳务费', '货款', '备用金', '借款', '还款'];
const COMPANY_SOURCE_KEYWORDS = ['公司', '公户', '客户', '项目', '工程款', '货款', '服务费', '供应商', '合作方'];
const CARRIER_ROLE_KEYWORDS = ['法人', '法定代表人', '实控人', '实际控制人', '财务', '出纳', '股东', '高管', '中间人', '代收', '代付'];

const LENDING_COLUMNS = [
    ['index', '序号', 'number'], ['clue_type', '线索类型', 'text'], ['borrower_name', '借款方', 'text'],
    ['match_type', '匹配类型', 'text'], ['lender_names', '出借方', 'text'],
    ['repayment_receiver_names', '回款接收方', 'text'], ['related_accounts', '关联账户', 'text'],
    ['principal_count', '本金笔数', 'number'], ['principal_amount', '本金金额', 'currency'],
    ['principal_out_time', '本金流出时间', 'text'], ['repayment_count', '回款笔数', 'number'],
    ['repayment_amount', '回款金额', 'currency'], ['repayment_time', '回款时间', 'text'],
    ['suspected_interest', '疑似利息', 'currency'], ['periodic_interest', '周期收息', 'text'],
    ['periodic_interest_pattern', '收息周期', 'text'], ['monthly_rate_text', '月收益率', 'text'],
    ['interest_rate_text', '收益率', 'text'], ['annualized_rate_text', '年化收益率', 'text'],
    ['duration_text', '持续时间', 'text'], ['loan_cycle', '借贷周期', 'text'], ['fund_path', '资金路径', 'text'],
    ['evidence_tags', '证据标签', 'text'], ['hit_rules', '命中规则', 'text'],
    ['risk_score', '风险分', 'number'], ['risk_level', '风险等级', 'text'],
    ['suggested_materials', '建议调取材料', 'text'], ['row_ids', '流水ID', 'text'],
] as const;

const DIVIDEND_COLUMNS = [
    ['index', '序号', 'number'], ['clue_type', '线索类型', 'text'], ['related_company', '关联公司', 'text'],
    ['fund_source', '资金来源', 'text'], ['fund_carrier', '资金承载人', 'text'],
    ['fund_carrier_role', '承载人角色', 'text'], ['batch_type', '批次类型', 'text'],
    ['source_names', '付款方', 'text'], ['source_account_count', '付款账户数', 'number'],
    ['batch_date_range', '批次日期', 'text'], ['distribution_time', '分配时间', 'text'],
    ['recipient_names', '收款人', 'text'], ['distribution_objects', '分配对象', 'text'],
    ['recipient_count', '收款人数', 'number'], ['selected_recipient_names', '命中对象', 'text'],
    ['selected_recipient_count', '命中人数', 'number'], ['transaction_count', '交易笔数', 'number'],
    ['total_amount', '批次金额', 'currency'], ['distribution_amount', '分配金额', 'currency'],
    ['max_recipient_amount', '最大收款额', 'currency'], ['min_recipient_amount', '最小收款额', 'currency'],
    ['amount_pattern', '金额模式', 'text'], ['suspected_distribution_ratio', '疑似分配比例', 'text'],
    ['historical_batch_count', '历史批次', 'number'], ['disguise_keywords', '伪装摘要', 'text'],
    ['cash_clue_count', '取现笔数', 'number'], ['cash_clue_amount', '取现金额', 'currency'],
    ['fund_path', '资金路径', 'text'], ['hit_rules', '命中规则', 'text'],
    ['confidence_level', '置信度', 'text'], ['clue_score', '线索分', 'number'],
    ['risk_score', '风险分', 'number'], ['risk_level', '风险等级', 'text'],
    ['suggested_materials', '建议调取材料', 'text'], ['row_ids', '流水ID', 'text'],
] as const;

function assertNotAborted(signal?: AbortSignal): void {
    if (!signal?.aborted) return;
    throw signal.reason instanceof Error ? signal.reason : new Error('Analysis execution cancelled');
}

function toText(value: unknown): string {
    return String(value ?? '').trim();
}

function toAmount(value: unknown): number {
    const parsed = Number(String(value ?? '').replace(/,/g, ''));
    return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
}

function toTimestamp(value: unknown): number {
    const source = toText(value);
    if (!source) return 0;
    const parsed = new Date(source.includes('T') ? source : source.replace(/-/g, '/')).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
}

function direction(row: Record<string, unknown>): 'in' | 'out' | '' {
    return resolveTransactionDirection(row.debit_credit_flag || row.direction || row.transaction_type, row.amount);
}

function splitTokens(value: unknown): string[] {
    return Array.from(new Set(toText(value).split(/[、，,;；\n\r\t ]+/).map(item => item.trim()).filter(Boolean)));
}

function includesToken(value: unknown, tokens: string[]): boolean {
    const source = toText(value);
    return Boolean(source) && tokens.some(token => source === token || source.includes(token) || token.includes(source));
}

function rowMatchesTokens(row: Record<string, unknown>, tokens: string[]): boolean {
    return tokens.length > 0 && [
        row.account_name, row.card_number, row.account,
        row.opponent_name, row.opponent_account, row.opponent_card_number,
    ].some(value => includesToken(value, tokens));
}

function addBounded(set: Set<string>, value: unknown): void {
    const normalized = toText(value);
    if (normalized && set.size < MAX_SET_VALUES) set.add(normalized);
}

function appendIds(target: Array<string | number>, values: Array<string | number>): void {
    for (const value of values) {
        if (target.length >= MAX_EMBEDDED_ROW_IDS) return;
        if (!target.includes(value)) target.push(value);
    }
}

function round(value: number, digits = 2): number {
    return Number(value.toFixed(digits));
}

function join(set: Set<string>): string {
    return Array.from(set).join('、');
}

/** 集合成员一致性比较（与插入顺序无关），用于绕道回款等口径判定 */
function sameMembers(left: Set<string>, right: Set<string>): boolean {
    if (left.size !== right.size) return false;
    for (const value of left) {
        if (!right.has(value)) return false;
    }
    return true;
}

function contentOf(row: Record<string, unknown>): string {
    return [row.summary, row.remark, row.transaction_type, row.debit_credit_flag]
        .map(toText).filter(Boolean).join(' ');
}

function dateTimeText(ms: number): string {
    if (!ms) return '-';
    // toTimestamp 按本地时区解析，这里必须按本地时区格式化；
    // 若用 toISOString() 会输出 UTC，中国环境下取证时间早 8 小时且凌晨交易跨日
    const date = new Date(ms);
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
        + ` ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function encodePosition(position: number): string {
    return Buffer.from(JSON.stringify({ position }), 'utf8').toString('base64url');
}

function decodePosition(cursor: string | null): number {
    if (!cursor) return 0;
    try {
        const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as { position?: unknown };
        if (!Number.isSafeInteger(parsed.position) || Number(parsed.position) < 0) throw new Error('invalid position');
        return Number(parsed.position);
    } catch (error) {
        throw new Error(`Invalid financial-clue cursor: ${error instanceof Error ? error.message : String(error)}`);
    }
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
                    table.index(['execution_id', 'position'], 'idx_financial_clue_result_page');
                    table.index(['created_at'], 'idx_financial_clue_result_created');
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

function selectedOwnerLookup(selection: AnalysisPluginV1Selection, extraNames: string[] = []): {
    ownerByCard: Map<string, string>;
    selectedNames: Set<string>;
    selectedValues: Set<string>;
} {
    const ownerByCard = new Map<string, string>();
    const selectedNames = new Set<string>(extraNames);
    const selectedValues = new Set(selection.bankCards.map(toText).filter(Boolean));
    for (const subject of selection.subjects) {
        const name = toText(subject.name || subject.id);
        if (name) selectedNames.add(name);
        for (const card of subject.bankCards || []) {
            const normalized = toText(card);
            if (!normalized) continue;
            selectedValues.add(normalized);
            ownerByCard.set(normalized, name || normalized);
        }
    }
    return { ownerByCard, selectedNames, selectedValues };
}

function applyIndexedSelectionScope(
    query: Knex.QueryBuilder,
    options: FinancialClueQueryOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
): void {
    const { bankCards, profileIds } = resolveSystemBankSelectionValues(options.selection);
    query.where(builder => {
        let hasCondition = false;
        if (bankCards.length && availableFields.has('card_number')) {
            builder.whereIn('card_number', bankCards);
            hasCondition = true;
        }
        if (bankCards.length && availableFields.has('account')) {
            const applyAccount = (nested: Knex.QueryBuilder) => {
                if (availableFields.has('card_number')) {
                    nested.where(card => card.whereNull('card_number').orWhere('card_number', ''));
                }
                nested.whereIn('account', bankCards);
            };
            if (hasCondition) builder.orWhere(applyAccount);
            else builder.where(applyAccount);
            hasCondition = true;
        }
        if (hasProfileLinks && profileIds.length) {
            const linkedRows = options.caseKnex('profile_data_links')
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

async function scanScopedRows(
    options: FinancialClueQueryOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
    visit: (row: Record<string, unknown>) => void,
): Promise<{ rowsRead: number; queries: number }> {
    if (!availableFields.has('id') || !availableFields.has('transaction_time')) return { rowsRead: 0, queries: 0 };
    const requestedFields = [
        'id', 'transaction_time', 'amount', 'debit_credit_flag', 'direction', 'transaction_type',
        'account_name', 'card_number', 'account', 'opponent_name', 'opponent_account',
        'opponent_card_number', 'summary', 'remark',
    ].filter(field => availableFields.has(field));
    let cursor: ScanCursor | null = null;
    let rowsRead = 0;
    let queries = 0;
    const startDate = toText(params.startDate);
    const endDate = toText(params.endDate);

    while (true) {
        assertNotAborted(options.signal);
        const query = options.caseKnex('bank_transactions').select(requestedFields);
        applyIndexedSelectionScope(query, options, availableFields, hasProfileLinks);
        query.whereNotNull('transaction_time').andWhereRaw("TRIM(CAST(?? AS TEXT)) <> ''", ['transaction_time']);
        if (startDate) query.andWhere('transaction_time', '>=', startDate);
        if (endDate) query.andWhere('transaction_time', '<=', `${endDate}\uffff`);
        if (cursor) {
            query.andWhere(builder => builder
                .where('transaction_time', '>', cursor!.time)
                .orWhere(nested => nested
                    .where('transaction_time', cursor!.time)
                    .andWhere('id', '>', cursor!.id)));
        }
        const page = (await query.orderBy('transaction_time', 'asc').orderBy('id', 'asc').limit(SCAN_PAGE_SIZE)) as unknown as Array<Record<string, unknown>>;
        queries += 1;
        if (!page.length) break;
        for (const row of page) {
            visit(row);
            rowsRead += 1;
        }
        const last = page[page.length - 1];
        cursor = { time: toText(last.transaction_time), id: Number(last.id) };
        options.onProgress?.({
            percent: Math.min(85, 5 + Math.floor(rowsRead / 50_000)),
            message: `已扫描 ${rowsRead.toLocaleString('zh-CN')} 条流水`,
        });
        if (page.length < SCAN_PAGE_SIZE) break;
    }
    return { rowsRead, queries };
}

function createLendingState(borrower: string, borrowerGroupLabel: string): LendingState {
    return {
        borrower, borrowerGroupLabel, firstPrincipalMs: 0,
        pendingPrincipalCount: 0, pendingPrincipalAmount: 0, pendingPrincipalLastMs: 0,
        pendingPrincipalIds: [], pendingLenderNames: new Set(), pendingPrincipalCards: new Set(),
        pendingPrincipalOpponentAccounts: new Set(), eligiblePrincipalCount: 0, eligiblePrincipalAmount: 0,
        eligiblePrincipalLastMs: 0, eligiblePrincipalIds: [], lenderNames: new Set(), principalCards: new Set(),
        principalOpponentAccounts: new Set(), repaymentCount: 0, repaymentAmount: 0,
        firstRepaymentMs: 0, lastRepaymentMs: 0, repaymentIds: [], repaymentNames: new Set(),
        repaymentCards: new Set(), repaymentOpponentAccounts: new Set(), borrowerNames: new Set(),
        borrowerAccounts: new Set(), keywords: new Set(), periodicCount: 0, periodicAmount: 0,
        periodicIntervalSum: 0, periodicIntervalMin: Number.POSITIVE_INFINITY,
        periodicIntervalMax: 0, periodicLastMs: 0,
    };
}

function flushPendingPrincipals(state: LendingState): void {
    state.eligiblePrincipalCount += state.pendingPrincipalCount;
    state.eligiblePrincipalAmount += state.pendingPrincipalAmount;
    state.eligiblePrincipalLastMs = state.pendingPrincipalLastMs || state.eligiblePrincipalLastMs;
    appendIds(state.eligiblePrincipalIds, state.pendingPrincipalIds);
    state.pendingLenderNames.forEach(value => addBounded(state.lenderNames, value));
    state.pendingPrincipalCards.forEach(value => addBounded(state.principalCards, value));
    state.pendingPrincipalOpponentAccounts.forEach(value => addBounded(state.principalOpponentAccounts, value));
    state.pendingPrincipalCount = 0;
    state.pendingPrincipalAmount = 0;
    state.pendingPrincipalLastMs = 0;
    state.pendingPrincipalIds = [];
    state.pendingLenderNames.clear();
    state.pendingPrincipalCards.clear();
    state.pendingPrincipalOpponentAccounts.clear();
}

function lendingRiskLevel(score: number): string {
    if (score >= 85) return '高度疑似持续性放贷吃息';
    if (score >= 70) return '高度疑似单笔放贷获利';
    if (score >= 50) return '需要结合借条、合同、聊天记录核实';
    return '普通资金往来可能性较高';
}

async function aggregateLending(
    options: FinancialClueQueryOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Promise<FinancialAggregation> {
    const minAmount = Math.max(0, Number(params.minAmount || 0));
    const minInterestRate = Math.max(0, Number(params.minInterestRate ?? 3));
    const maxRepaymentMs = Math.max(1, Number(params.maxRepaymentMonths || 24)) * 31 * DAY_MS;
    const referenceAnnualRate = Math.max(0, Number(params.referenceAnnualRate || 36));
    const lenderTokens = splitTokens(params.lenderAccountGroup || params.lender_account_group);
    const borrowerTokens = splitTokens(params.borrowerAccountGroup || params.borrower_account_group);
    const selection = selectedOwnerLookup(options.selection, lenderTokens);
    const groups = new Map<string, LendingState>();
    let groupLimitReached = false;
    // 本人卡之间互转不是借贷（审查报告 M-4）
    const ownGroups = shouldExcludeOwnTransfers(params) ? await loadOwnAccountGroups(options.caseKnex) : null;
    let excludedOwnTransfers = 0;

    const scan = await scanScopedRows(options, availableFields, hasProfileLinks, params, row => {
        const at = toTimestamp(row.transaction_time);
        const rowAmount = toAmount(row.amount);
        const rowDirection = direction(row);
        const opponentName = toText(row.opponent_name);
        if (!at || !rowDirection || !opponentName) return;
        if (ownGroups?.isSelfTransfer(row)) {
            excludedOwnTransfers += 1;
            return;
        }
        // 最小金额只用于筛选出借本金；周期收息的单笔金额通常远低于本金，不能按同一门槛过滤
        if (rowDirection === 'out' && rowAmount < minAmount) return;
        const grouped = rowMatchesTokens(row, borrowerTokens);
        const borrower = grouped ? '__borrower_group__' : opponentName;
        let state = groups.get(borrower);
        if (!state) {
            // 内存硬顶：每个对手户名一份状态（含十余个 Set），高基数场景必须封顶。
            // 放贷吃息需要同一对手的多笔往来才能成立，超限后的新对手直接跳过不影响已有分组的判定
            if (groups.size >= MAX_LENDING_GROUPS) {
                groupLimitReached = true;
                return;
            }
            state = createLendingState(
                borrower,
                grouped ? `借款人账户组(${borrowerTokens.slice(0, 3).join('、')})` : '',
            );
            groups.set(borrower, state);
        }
        const card = toText(row.card_number || row.account);
        const accountName = selection.ownerByCard.get(card) || toText(row.account_name) || card || '已选对象';
        const opponentAccount = toText(row.opponent_account || row.opponent_card_number);
        addBounded(state.borrowerNames, opponentName);
        addBounded(state.borrowerAccounts, opponentAccount);
        const content = contentOf(row);
        for (const keyword of [...LENDING_KEYWORDS, ...INTEREST_KEYWORDS]) {
            if (content.includes(keyword)) state.keywords.add(keyword);
        }

        if (rowDirection === 'out') {
            if (!state.firstPrincipalMs) state.firstPrincipalMs = at;
            state.pendingPrincipalCount += 1;
            state.pendingPrincipalAmount += rowAmount;
            state.pendingPrincipalLastMs = at;
            appendIds(state.pendingPrincipalIds, [row.id as string | number]);
            addBounded(state.pendingLenderNames, accountName);
            addBounded(state.pendingPrincipalCards, card);
            addBounded(state.pendingPrincipalOpponentAccounts, opponentAccount);
            return;
        }

        if (!state.firstPrincipalMs || at < state.firstPrincipalMs || at > state.firstPrincipalMs + maxRepaymentMs) return;
        flushPendingPrincipals(state);
        if (!state.eligiblePrincipalAmount) return;
        state.repaymentCount += 1;
        state.repaymentAmount += rowAmount;
        state.firstRepaymentMs ||= at;
        state.lastRepaymentMs = at;
        appendIds(state.repaymentIds, [row.id as string | number]);
        addBounded(state.repaymentNames, accountName);
        addBounded(state.repaymentCards, card);
        addBounded(state.repaymentOpponentAccounts, opponentAccount);
        if (rowAmount <= Math.max(1, state.eligiblePrincipalAmount * 0.2)) {
            if (state.periodicLastMs) {
                const interval = Math.max(0, (at - state.periodicLastMs) / DAY_MS);
                state.periodicIntervalSum += interval;
                state.periodicIntervalMin = Math.min(state.periodicIntervalMin, interval);
                state.periodicIntervalMax = Math.max(state.periodicIntervalMax, interval);
            }
            state.periodicLastMs = at;
            state.periodicCount += 1;
            state.periodicAmount += rowAmount;
        }
    });

    const output: OutputRow[] = [];
    let matchedCount = 0;
    for (const state of groups.values()) {
        if (!state.eligiblePrincipalCount || !state.repaymentCount || !state.eligiblePrincipalAmount) continue;
        const avgInterval = state.periodicCount > 1
            ? state.periodicIntervalSum / (state.periodicCount - 1)
            : 0;
        const intervalLabel = avgInterval >= 25 && avgInterval <= 35
            ? '按月收息'
            : avgInterval >= 85 && avgInterval <= 95
                ? '按季收息'
                : avgInterval >= 170 && avgInterval <= 190
                    ? '半年收息'
                    : '';
        const periodicDetected = state.periodicCount >= 2
            && (Boolean(intervalLabel) || state.periodicIntervalMax - state.periodicIntervalMin <= 12);
        const suspectedInterest = state.repaymentAmount > state.eligiblePrincipalAmount
            ? state.repaymentAmount - state.eligiblePrincipalAmount
            : periodicDetected ? state.periodicAmount : 0;
        const interestRate = suspectedInterest / state.eligiblePrincipalAmount * 100;
        if (suspectedInterest <= 0 || interestRate < minInterestRate) continue;
        matchedCount += 1;
        const durationDays = Math.max(1, (state.lastRepaymentMs - state.firstPrincipalMs) / DAY_MS);
        const annualizedRate = interestRate / durationDays * 365;
        const accountMatch = Array.from(state.repaymentOpponentAccounts)
            .some(value => state.principalOpponentAccounts.has(value));
        // 用集合成员比较而非拼接字符串比较：后者受 Set 插入顺序影响，同一批主体因扫描顺序不同会误判"绕道"
        const bypassed = !sameMembers(state.lenderNames, state.repaymentNames)
            || !sameMembers(state.principalCards, state.repaymentCards)
            || !accountMatch
            || state.borrowerAccounts.size > 1
            || state.borrowerNames.size > 1;
        const hasPrincipalReturn = state.repaymentAmount >= state.eligiblePrincipalAmount;
        const evidenceTags = ['同户名借款方'];
        const hitRules = ['存在大额疑似本金流出'];
        if (state.eligiblePrincipalCount > 1) evidenceTags.push('多笔本金/追加本金');
        if (state.repaymentCount > 1) evidenceTags.push('多笔回款');
        if (hasPrincipalReturn) hitRules.push('后续存在对应本金回流');
        if (state.repaymentAmount > state.eligiblePrincipalAmount) {
            evidenceTags.push('本息合并回流');
            hitRules.push('回款总额明显大于本金');
        }
        if (periodicDetected) {
            evidenceTags.push(intervalLabel || `约每${round(avgInterval, 1)}天收息`);
            hitRules.push('存在周期性利息收入');
        }
        if (state.keywords.size) {
            evidenceTags.push('摘要命中借贷/收益关键词');
            hitRules.push(`摘要关键词：${join(state.keywords)}`);
        }
        evidenceTags.push(accountMatch ? '对方账号一致' : '对方账号未强制匹配');
        if (bypassed) {
            evidenceTags.push('跨对象或跨账户回款');
            hitRules.push('可能通过亲属、中间人或公司账户绕道');
        }
        if (referenceAnnualRate > 0 && annualizedRate > referenceAnnualRate) evidenceTags.push('年化收益偏高');
        const riskScore = Math.min(100, Math.round(
            20 + (hasPrincipalReturn ? 20 : 0) + (state.repaymentAmount > state.eligiblePrincipalAmount ? 20 : 0)
            + (periodicDetected ? 15 : 0) + (state.keywords.size ? 10 : 0)
            + (state.eligiblePrincipalCount + state.repaymentCount >= 3 ? 10 : 0) + (bypassed ? 5 : 0),
        ));
        const borrowerName = state.borrowerGroupLabel || join(state.borrowerNames) || state.borrower;
        const lenderNames = join(state.lenderNames) || '已选对象';
        const repaymentNames = join(state.repaymentNames) || '已选对象';
        const rowIds: Array<string | number> = [];
        appendIds(rowIds, state.eligiblePrincipalIds);
        appendIds(rowIds, state.repaymentIds);
        output.push({
            index: 0,
            clue_type: periodicDetected ? '疑似持续性放贷吃息' : '疑似放贷吃息',
            borrower_name: borrowerName,
            match_type: state.eligiblePrincipalCount > 1 || state.repaymentCount > 1 ? '汇总匹配' : '单笔匹配',
            lender_names: lenderNames,
            repayment_receiver_names: repaymentNames,
            related_accounts: Array.from(new Set([...state.principalCards, ...state.repaymentCards])).join('、'),
            principal_count: state.eligiblePrincipalCount,
            principal_amount: round(state.eligiblePrincipalAmount),
            principal_out_time: `${dateTimeText(state.firstPrincipalMs)} 至 ${dateTimeText(state.eligiblePrincipalLastMs)}`,
            repayment_count: state.repaymentCount,
            repayment_amount: round(state.repaymentAmount),
            repayment_time: `${dateTimeText(state.firstRepaymentMs)} 至 ${dateTimeText(state.lastRepaymentMs)}`,
            suspected_interest: round(suspectedInterest),
            periodic_interest: periodicDetected ? '是' : '否',
            periodic_interest_pattern: periodicDetected ? (intervalLabel || `约每${round(avgInterval, 1)}天`) : '-',
            monthly_rate_text: periodicDetected && avgInterval > 0
                ? `${round((state.periodicAmount / state.periodicCount) / state.eligiblePrincipalAmount / (avgInterval / 30) * 100)}%`
                : '0%',
            interest_rate_text: `${round(interestRate)}%`,
            annualized_rate_text: `${round(annualizedRate)}%`,
            duration_text: `${Math.max(1, Math.round(durationDays))}天`,
            loan_cycle: durationDays <= 30 ? '短期过桥' : durationDays <= 180 ? '短期借贷' : '长期借贷',
            fund_path: `${lenderNames} -> ${borrowerName} -> ${repaymentNames}`,
            evidence_tags: evidenceTags.join('、'),
            hit_rules: hitRules.join('、'),
            risk_score: riskScore,
            risk_level: lendingRiskLevel(riskScore),
            suggested_materials: '借条、借款合同、聊天记录、通话记录、抵押担保材料、企业资金用途、双方关系说明',
            row_ids: JSON.stringify(rowIds),
        });
    }
    groups.clear();
    output.sort((left, right) => Number(right.risk_score) - Number(left.risk_score)
        || Number(right.suspected_interest) - Number(left.suspected_interest)
        || Number(right.principal_amount) - Number(left.principal_amount));
    return {
        rows: output,
        matchedCount,
        ...scan,
        ...(groupLimitReached ? { groupLimitReached: MAX_LENDING_GROUPS } : {}),
        ...(ownGroups ? { excludedOwnTransfers } : {}),
    };
}

function dayNumber(value: number): number {
    return Math.floor(value / DAY_MS);
}

function isCashWithdrawal(row: Record<string, unknown>): boolean {
    const content = contentOf(row).toLowerCase();
    return ['取现', '提现', 'atm', '现金支取'].some(keyword => content.includes(keyword));
}

function classifyAmountPattern(amounts: number[], tolerancePercent: number): string {
    if (amounts.length < 2) return '单一收款人';
    const average = amounts.reduce((sum, value) => sum + value, 0) / amounts.length;
    const equal = amounts.every(value => Math.abs(value - average) / Math.max(average, 1) * 100 <= tolerancePercent);
    if (equal) return '近似等额分配';
    const sorted = amounts.slice().sort((left, right) => right - left);
    const sum = sorted.reduce((total, value) => total + value, 0);
    const ratios = sorted.map(value => value / Math.max(sum, 1));
    const rounded = ratios.map(value => Math.round(value * 20) / 20);
    return new Set(rounded).size < rounded.length ? '疑似按比例分配' : '非规则分配';
}

function dividendRiskLevel(score: number): string {
    if (score >= 80) return '高度疑似';
    if (score >= 60) return '较高风险';
    if (score >= 40) return '需要关注';
    return '一般线索';
}

async function aggregateDividend(
    options: FinancialClueQueryOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Promise<FinancialAggregation> {
    const roleMode = toText(params.roleMode || 'auto');
    const windowDays = Math.max(0, Number(params.batchWindowDays ?? 3));
    const maxSpanDays = Math.max(0, windowDays * 2);
    const minRecipients = Math.max(2, Number(params.minRecipients || 3));
    const minAmount = Math.max(0, Number(params.minAmount || 0));
    const tolerance = Math.max(0, Number(params.amountTolerancePercent ?? 10));
    const sourceLookbackMs = Math.max(1, Number(params.sourceLookbackDays ?? 30)) * DAY_MS;
    const sourceMinAmount = Math.max(0, Number(params.sourceMinAmount ?? Math.max(minAmount, 50_000)));
    const carrierTokens = splitTokens(params.companyFundCarrierGroup || params.company_fund_carrier_group);
    const sourceTokens = splitTokens(params.companyInterestSourceGroup || params.company_interest_source_group);
    const recipientTokens = splitTokens(params.dividendRecipientGroup || params.dividend_recipient_group);
    const selection = selectedOwnerLookup(options.selection);
    const active = new Map<string, DividendCluster>();
    const evidenceBySource = new Map<string, SourceEvidence[]>();
    const output: Array<{ source: string; row: OutputRow }> = [];
    const batchCountBySource = new Map<string, number>();
    let matchedCount = 0;

    const finalize = (cluster: DividendCluster) => {
        const recipientNames = Array.from(cluster.recipientAmounts.keys());
        if (recipientNames.length < minRecipients) return;
        const carrierMatched = selection.selectedNames.has(cluster.source)
            || selection.selectedValues.has(cluster.sourceAccount)
            || includesToken(cluster.source, carrierTokens)
            || CARRIER_ROLE_KEYWORDS.some(keyword => cluster.source.includes(keyword));
        const selectedRecipients = recipientNames.filter(name => (
            selection.selectedNames.has(name)
            || selection.selectedValues.has(name)
            || includesToken(name, recipientTokens)
        ));
        if (roleMode === 'receiver' && selectedRecipients.length === 0) return;
        if (roleMode === 'payer' && !carrierMatched) return;
        matchedCount += 1;
        batchCountBySource.set(cluster.source, (batchCountBySource.get(cluster.source) || 0) + 1);
        const amounts = Array.from(cluster.recipientAmounts.values());
        const amountPattern = classifyAmountPattern(amounts, tolerance);
        const sourceEvidence = cluster.sourceEvidence;
        const preferredEvidence = sourceEvidence.filter(item => (
            sourceTokens.length ? includesToken(`${item.name} ${item.content}`, sourceTokens) : COMPANY_SOURCE_KEYWORDS
                .some(keyword => `${item.name} ${item.content}`.includes(keyword))
        ));
        const evidence = preferredEvidence.length ? preferredEvidence : sourceEvidence;
        const sourceNames = Array.from(new Set(evidence.map(item => item.name).filter(Boolean))).slice(0, 20);
        const disguiseKeywords = DISGUISE_KEYWORDS.filter(keyword => Array.from(cluster.contents).some(value => value.includes(keyword)));
        const hitRules: string[] = [];
        let score = 0;
        if (carrierMatched) { score += 20; hitRules.push('付款人为资金承载人'); }
        if (evidence.length) { score += 20; hitRules.push('付款前存在公司或项目资金流入'); }
        if (selectedRecipients.length) { score += 20; hitRules.push('收款人命中股东或关系人'); }
        if (recipientNames.length >= minRecipients) { score += 10; hitRules.push('同期向多人分散转账'); }
        if (amountPattern !== '非规则分配') { score += 15; hitRules.push('金额呈等额或比例分配特征'); }
        if (disguiseKeywords.length) { score += 5; hitRules.push('摘要使用模糊名义'); }
        score = Math.min(100, score);
        const displayedRecipients = recipientNames.slice(0, 200);
        const relatedCompany = sourceNames.join('、') || '-';
        output.push({
            source: cluster.source,
            row: {
                index: 0,
                clue_type: '疑似股东分红 / 疑似个人账户代发分红',
                related_company: relatedCompany,
                fund_source: sourceNames.join('、') || '待核实',
                fund_carrier: cluster.source,
                fund_carrier_role: includesToken(cluster.source, carrierTokens) ? '指定资金承载人' : '已选分析对象',
                batch_type: '资金承载人发放批次',
                source_names: cluster.source,
                source_account_count: cluster.sourceAccount ? 1 : 0,
                batch_date_range: `${cluster.firstTime.slice(0, 10)} 至 ${cluster.lastTime.slice(0, 10)}`,
                distribution_time: `${cluster.firstTime.slice(0, 10)} 至 ${cluster.lastTime.slice(0, 10)}`,
                recipient_names: displayedRecipients.join('、'),
                distribution_objects: displayedRecipients.join('、'),
                recipient_count: recipientNames.length,
                selected_recipient_names: selectedRecipients.slice(0, 200).join('、') || '-',
                selected_recipient_count: selectedRecipients.length,
                transaction_count: cluster.transactionCount,
                total_amount: round(cluster.totalAmount),
                distribution_amount: round(cluster.totalAmount),
                max_recipient_amount: round(cluster.maxRecipientAmount),
                min_recipient_amount: round(cluster.minRecipientAmount),
                amount_pattern: amountPattern,
                suspected_distribution_ratio: amounts.length
                    ? amounts.map(value => `${round(value / cluster.totalAmount * 100, 1)}%`).slice(0, 20).join('、')
                    : '-',
                historical_batch_count: 1,
                disguise_keywords: disguiseKeywords.join('、') || '-',
                cash_clue_count: cluster.cashClueCount,
                cash_clue_amount: round(cluster.cashClueAmount),
                fund_path: `${relatedCompany === '-' ? '公司/客户/项目方/供应商' : relatedCompany} -> ${cluster.source} -> ${displayedRecipients.join('、')}`,
                hit_rules: hitRules.join('、'),
                confidence_level: score >= 80 ? '高' : score >= 60 ? '中高' : score >= 40 ? '中' : '低',
                clue_score: score,
                risk_score: score,
                risk_level: dividendRiskLevel(score),
                suggested_materials: '公司账簿、利润分配表、股东协议、代持协议、财务凭证、完税记录、聊天记录',
                row_ids: JSON.stringify(cluster.rowIds),
            },
        });
    };

    const scan = await scanScopedRows(options, availableFields, hasProfileLinks, params, row => {
        const at = toTimestamp(row.transaction_time);
        const rowAmount = toAmount(row.amount);
        const rowDirection = direction(row);
        if (!at || !rowDirection) return;
        const card = toText(row.card_number || row.account);
        const source = toText(row.account_name) || selection.ownerByCard.get(card) || card;
        if (!source) return;
        const evidence = evidenceBySource.get(source) || [];
        while (evidence.length && evidence[0].at < at - sourceLookbackMs) evidence.shift();
        evidenceBySource.set(source, evidence);
        if (rowDirection === 'in' && rowAmount >= sourceMinAmount) {
            evidence.push({
                at,
                amount: rowAmount,
                name: toText(row.opponent_name || row.opponent_account || row.opponent_card_number),
                content: contentOf(row),
                rowId: row.id as string | number,
            });
            if (evidence.length > 500) evidence.splice(0, evidence.length - 500);
        }
        const current = active.get(source);
        if (current && isCashWithdrawal(row)
            && dayNumber(at) >= current.startDay - windowDays
            && dayNumber(at) <= current.endDay + windowDays) {
            current.cashClueCount += 1;
            current.cashClueAmount += rowAmount;
            appendIds(current.rowIds, [row.id as string | number]);
        }
        if (rowDirection !== 'out' || rowAmount < minAmount) return;
        const recipient = toText(row.opponent_name || row.opponent_account || row.opponent_card_number);
        if (!recipient || recipient === source) return;
        const day = dayNumber(at);
        let cluster = active.get(source);
        if (cluster && (day - cluster.endDay > windowDays || day - cluster.startDay > maxSpanDays)) {
            finalize(cluster);
            active.delete(source);
            cluster = undefined;
        }
        if (!cluster) {
            cluster = {
                source, sourceAccount: card, startDay: day, endDay: day,
                firstTime: toText(row.transaction_time), lastTime: toText(row.transaction_time),
                transactionCount: 0, totalAmount: 0, minRecipientAmount: Number.POSITIVE_INFINITY,
                maxRecipientAmount: 0, recipientAmounts: new Map(), selectedRecipients: new Set(),
                contents: new Set(), rowIds: [], sourceEvidence: evidence.map(item => ({ ...item })),
                cashClueCount: 0, cashClueAmount: 0,
            };
            active.set(source, cluster);
        }
        cluster.endDay = Math.max(cluster.endDay, day);
        cluster.lastTime = toText(row.transaction_time);
        cluster.transactionCount += 1;
        cluster.totalAmount += rowAmount;
        cluster.minRecipientAmount = Math.min(cluster.minRecipientAmount, rowAmount);
        cluster.maxRecipientAmount = Math.max(cluster.maxRecipientAmount, rowAmount);
        cluster.recipientAmounts.set(recipient, (cluster.recipientAmounts.get(recipient) || 0) + rowAmount);
        if (selection.selectedNames.has(recipient) || selection.selectedValues.has(recipient) || includesToken(recipient, recipientTokens)) {
            cluster.selectedRecipients.add(recipient);
        }
        const content = contentOf(row);
        if (content) cluster.contents.add(content);
        appendIds(cluster.rowIds, [row.id as string | number]);
    });
    active.forEach(finalize);
    active.clear();
    evidenceBySource.clear();
    output.forEach(item => {
        item.row.historical_batch_count = batchCountBySource.get(item.source) || 1;
        if (Number(item.row.historical_batch_count) >= 2) {
            item.row.clue_score = Math.min(100, Number(item.row.clue_score) + 10);
            item.row.risk_score = item.row.clue_score;
            item.row.risk_level = dividendRiskLevel(Number(item.row.clue_score));
            item.row.hit_rules = `${toText(item.row.hit_rules)}、多个周期重复出现类似分配`;
        }
    });
    output.sort((left, right) => Number(right.row.clue_score) - Number(left.row.clue_score)
        || Number(right.row.recipient_count) - Number(left.row.recipient_count)
        || Number(right.row.total_amount) - Number(left.row.total_amount));
    return { rows: output.map(item => item.row), matchedCount, ...scan };
}

export async function runSystemFinancialClueQuery(
    options: FinancialClueQueryOptions,
): Promise<AnalysisPluginV1PackageRunResult> {
    const startedAt = Date.now();
    assertNotAborted(options.signal);
    validateAnalysisPluginV1Selection(options.packageDefinition, options.selection);
    const paramsResult = resolveAnalysisPluginV1Params(options.packageDefinition.manifest.params, options.params || {});
    if (!paramsResult.success) throw new Error(`Invalid analysis plugin parameters: ${paramsResult.errors.join('; ')}`);
    const columnInfo = await options.caseKnex('bank_transactions').columnInfo();
    const availableFields = new Set(Object.keys(columnInfo));
    const hasProfileLinks = await options.caseKnex.schema.hasTable('profile_data_links');
    await ensureResultTable(options.caseKnex);
    const cleanup = async () => {
        await options.caseKnex(RESULT_TABLE).where('execution_id', options.executionId).delete();
    };
    await cleanup();
    options.onProgress?.({ percent: 3, message: '正在扫描流水并执行后端分析' });

    try {
        const aggregated = options.pluginId === 'lending_interest_analysis'
            ? await aggregateLending(options, availableFields, hasProfileLinks, paramsResult.values)
            : await aggregateDividend(options, availableFields, hasProfileLinks, paramsResult.values);
        assertNotAborted(options.signal);
        const maxResults = Math.max(1, options.packageDefinition.manifest.budget.maxResultRows);
        const materialized = aggregated.rows.slice(0, maxResults);
        materialized.forEach((row, index) => { row.index = index + 1; });
        const createdAt = Date.now();
        let insertedBytes = 0;
        let insertQueries = 0;
        for (let offset = 0; offset < materialized.length; offset += RESULT_FLUSH_SIZE) {
            assertNotAborted(options.signal);
            const records = materialized.slice(offset, offset + RESULT_FLUSH_SIZE).map((row, index) => {
                const rowJson = JSON.stringify(row);
                insertedBytes += Buffer.byteLength(rowJson, 'utf8');
                return {
                    execution_id: options.executionId,
                    position: offset + index + 1,
                    row_json: rowJson,
                    created_at: createdAt,
                };
            });
            if (records.length) {
                await options.caseKnex.batchInsert(RESULT_TABLE, records, RESULT_INSERT_BATCH_SIZE);
                insertQueries += Math.ceil(records.length / RESULT_INSERT_BATCH_SIZE);
            }
        }
        aggregated.rows.length = 0;
        const datasetId = `query:${options.executionId}:results`;
        const columns = options.pluginId === 'lending_interest_analysis' ? LENDING_COLUMNS : DIVIDEND_COLUMNS;
        const provider: AnalysisPluginV1DatasetProvider = {
            definition: {
                name: 'results',
                label: options.pluginId === 'lending_interest_analysis' ? '放贷吃息线索' : '股东分红线索',
                columns: columns.map(([key, label, type]) => ({ key, label, type })),
            },
            getPage: async (cursor, limit) => {
                assertNotAborted(options.signal);
                const position = decodePosition(cursor);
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
                    rows: pageRows.map(item => JSON.parse(item.row_json) as OutputRow),
                    nextCursor: hasNextPage && last ? encodePosition(last.position) : null,
                };
            },
        };
        const materializedCount = materialized.length;
        // 对手数超过 MAX_LENDING_GROUPS 时，之后出现的新对手没有参与判定，结果不完整（审查报告 M-2）
        const truncated = aggregated.matchedCount > materializedCount || Boolean(aggregated.groupLimitReached);
        options.onProgress?.({ percent: 100, message: '后端分析完成' });
        return {
            result: {
                summary: {
                    matchedCount: aggregated.matchedCount,
                    materializedCount,
                    truncated,
                    ...(aggregated.groupLimitReached ? {
                        truncatedReason: `交易对手超过 ${aggregated.groupLimitReached.toLocaleString('zh-CN')} 个，超出部分未参与分析，请缩小分析范围`,
                    } : {}),
                    fullSourceScan: !aggregated.groupLimitReached,
                    ...(aggregated.excludedOwnTransfers !== undefined ? { excludedOwnTransfers: aggregated.excludedOwnTransfers } : {}),
                    executionMode: 'native-financial-clue-materialized',
                },
                datasets: [{ datasetId, name: 'results', label: provider.definition.label }],
            },
            usage: {
                queries: aggregated.queries + insertQueries + 4,
                rowsRead: aggregated.rowsRead,
                resultRows: materializedCount,
                tempStorageBytes: insertedBytes,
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
