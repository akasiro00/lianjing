import type { Knex } from 'knex';
import { transactionDirectionOrDefault } from '../../../common/transactionDirection';

import {
    resolveAnalysisPluginV1Params,
    type AnalysisPluginV1Package,
} from '../../../common/analysisPluginV1';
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

interface FundAnalysisQueryOptions {
    caseKnex: Knex;
    executionId: string;
    packageDefinition: AnalysisPluginV1Package;
    resultArtifact: CompiledAnalysisResultVue;
    selection: AnalysisPluginV1Selection;
    params?: Record<string, unknown>;
    signal?: AbortSignal;
    onProgress?: (progress: { percent: number; message?: string }) => void;
}

interface ReportSubject {
    key: string;
    name: string;
    cards: Set<string>;
    fallback: boolean;
}

interface Stats {
    transactionCount: number;
    incomeCount: number;
    incomeAmount: number;
    expenseCount: number;
    expenseAmount: number;
    firstTime: string;
    lastTime: string;
    rowIds: Array<string | number>;
}

interface CardState {
    card: string;
    bankName: string;
    purposes: Set<string>;
    stats: Stats;
    cashDeposits: Stats;
    incomingTransfers: Stats;
    outgoingTransfers: Stats;
    incomingByOpponent: Map<string, Stats>;
}

interface SubjectState {
    subject: ReportSubject;
    bankNames: Set<string>;
    stats: Stats;
    cards: Map<string, CardState>;
    opponents: Map<string, Stats>;
    /** 对手数超过上限后的合并统计（总额/笔数不丢失，仅失去逐户粒度） */
    opponentOverflow: Stats;
    opponentOverflowRows: number;
}

type BankRow = Record<string, unknown>;

const SCAN_PAGE_SIZE = 10_000;
const MAX_DRILLDOWN_IDS = 200;
const MAX_PURPOSES = 12;
// 高基数对手场景的内存硬顶：超限后的新对手并入溢出桶，避免百万级流水下 Map 无上限膨胀
const MAX_TRACKED_OPPONENTS_PER_SUBJECT = 50_000;
const MAX_TRACKED_INCOMING_OPPONENTS_PER_CARD = 10_000;
const SOURCE_FIELDS = [
    'id', 'account_name', 'account', 'card_number', 'debit_credit_flag',
    'transaction_type', 'transaction_time', 'amount', 'opponent_name',
    'opponent_account', 'opponent_card_number', 'summary', 'remark',
    'bank_name', 'open_org_name', 'branch_name', 'trading_outlet', 'channel',
];
const RESULT_COLUMNS = [
    { key: 'index', label: '序号', type: 'number' },
    { key: 'subject_key', label: '分析对象标识', type: 'text' },
    { key: 'subject_name', label: '分析对象', type: 'text' },
    { key: 'section', label: '报告章节', type: 'text' },
    { key: 'row_type', label: '内容类型', type: 'text' },
    { key: 'bank_name', label: '银行', type: 'text' },
    { key: 'bank_count', label: '银行数', type: 'number' },
    { key: 'card_number', label: '银行卡号', type: 'text' },
    { key: 'card_tail', label: '银行卡尾号', type: 'text' },
    { key: 'card_count', label: '银行卡数', type: 'number' },
    { key: 'counterparty_name', label: '对方户名', type: 'text' },
    { key: 'transaction_count', label: '交易次数', type: 'number' },
    { key: 'income_count', label: '转入笔数', type: 'number' },
    { key: 'income_amount', label: '转入金额', type: 'currency' },
    { key: 'expense_count', label: '转出笔数', type: 'number' },
    { key: 'expense_amount', label: '转出金额', type: 'currency' },
    { key: 'total_amount', label: '总交易金额', type: 'currency' },
    { key: 'net_amount', label: '净转入金额', type: 'currency' },
    { key: 'cash_deposit_count', label: '现金存款笔数', type: 'number' },
    { key: 'cash_deposit_amount', label: '现金存款金额', type: 'currency' },
    { key: 'incoming_transfer_count', label: '接受他人转账笔数', type: 'number' },
    { key: 'incoming_transfer_amount', label: '接受他人转账金额', type: 'currency' },
    { key: 'outgoing_transfer_count', label: '转账他人笔数', type: 'number' },
    { key: 'outgoing_transfer_amount', label: '转账他人金额', type: 'currency' },
    { key: 'first_time', label: '首次交易时间', type: 'text' },
    { key: 'last_time', label: '末次交易时间', type: 'text' },
    { key: 'purpose', label: '银行卡用途', type: 'text' },
    { key: 'note', label: '备注', type: 'text' },
    { key: 'row_ids', label: '流水ID列表', type: 'text' },
] as const;
const CASH_DEPOSIT_PATTERN = /存现|现金存入|现金存款|现金缴存|柜面存|atm存/i;
const CASH_WITHDRAW_PATTERN = /取现|取款|现金支取|现金提取|柜面取|atm取/i;

function text(value: unknown): string {
    return value === null || value === undefined ? '' : String(value).trim();
}

function amount(value: unknown): number {
    const parsed = Number(text(value).replace(/,/g, ''));
    return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
}

function roundMoney(value: number): number {
    return Number(value.toFixed(2));
}

function direction(row: BankRow): 'in' | 'out' {
    return transactionDirectionOrDefault(row.debit_credit_flag || row.transaction_type, row.amount);
}

function transactionText(row: BankRow): string {
    return [row.summary, row.remark, row.transaction_type, row.channel, row.trading_outlet]
        .map(text).filter(Boolean).join(' ');
}

function isCashDeposit(row: BankRow): boolean {
    return direction(row) === 'in' && CASH_DEPOSIT_PATTERN.test(transactionText(row));
}

function isCashWithdraw(row: BankRow): boolean {
    return direction(row) === 'out' && CASH_WITHDRAW_PATTERN.test(transactionText(row));
}

function cardOf(row: BankRow): string {
    return text(row.card_number || row.account);
}

function bankOf(row: BankRow): string {
    return text(row.bank_name || row.open_org_name || row.branch_name);
}

function opponentOf(row: BankRow): string {
    return text(row.opponent_name || row.opponent_account || row.opponent_card_number);
}

function cardTail(card: string): string {
    return card.length > 4 ? card.slice(-4) : card;
}

function createStats(): Stats {
    return {
        transactionCount: 0,
        incomeCount: 0,
        incomeAmount: 0,
        expenseCount: 0,
        expenseAmount: 0,
        firstTime: '',
        lastTime: '',
        rowIds: [],
    };
}

function updateStats(stats: Stats, row: BankRow): void {
    const rowAmount = amount(row.amount);
    stats.transactionCount += 1;
    if (direction(row) === 'out') {
        stats.expenseCount += 1;
        stats.expenseAmount += rowAmount;
    } else {
        stats.incomeCount += 1;
        stats.incomeAmount += rowAmount;
    }
    const transactionTime = text(row.transaction_time);
    if (transactionTime && (!stats.firstTime || transactionTime < stats.firstTime)) stats.firstTime = transactionTime;
    if (transactionTime && (!stats.lastTime || transactionTime > stats.lastTime)) stats.lastTime = transactionTime;
    if (stats.rowIds.length < MAX_DRILLDOWN_IDS
        && (typeof row.id === 'string' || typeof row.id === 'number')) stats.rowIds.push(row.id);
}

function statsRow(stats: Stats): Record<string, unknown> {
    return {
        transaction_count: stats.transactionCount,
        income_count: stats.incomeCount,
        income_amount: roundMoney(stats.incomeAmount),
        expense_count: stats.expenseCount,
        expense_amount: roundMoney(stats.expenseAmount),
        total_amount: roundMoney(stats.incomeAmount + stats.expenseAmount),
        net_amount: roundMoney(stats.incomeAmount - stats.expenseAmount),
        first_time: stats.firstTime,
        last_time: stats.lastTime,
        row_ids: JSON.stringify(stats.rowIds),
    };
}

function createCardState(card: string): CardState {
    return {
        card,
        bankName: '',
        purposes: new Set(),
        stats: createStats(),
        cashDeposits: createStats(),
        incomingTransfers: createStats(),
        outgoingTransfers: createStats(),
        incomingByOpponent: new Map(),
    };
}

function addPurpose(card: CardState, row: BankRow): void {
    if (card.purposes.size >= MAX_PURPOSES) return;
    [row.transaction_type, row.summary, row.remark, row.channel].map(text).filter(Boolean).forEach((value) => {
        if (card.purposes.size < MAX_PURPOSES) card.purposes.add(value);
    });
}

function assertNotAborted(signal?: AbortSignal): void {
    if (!signal?.aborted) return;
    throw signal.reason instanceof Error ? signal.reason : new Error('Analysis execution cancelled');
}

function createReportSubjects(selection: AnalysisPluginV1Selection): ReportSubject[] {
    const selectedCards = new Set(selection.bankCards.map(text).filter(Boolean));
    const claimedCards = new Set<string>();
    const subjects = selection.subjects.map((subject, index) => {
        const cards = new Set((subject.bankCards || []).map(text).filter(card => (
            (!selectedCards.size || selectedCards.has(card)) && !claimedCards.has(card)
        )));
        cards.forEach(card => claimedCards.add(card));
        return {
            key: `${text(subject.type) || 'other'}:${text(subject.id) || index + 1}`,
            name: text(subject.name) || `对象${index + 1}`,
            cards,
            fallback: false,
        };
    });
    selectedCards.forEach((card) => {
        if (!claimedCards.has(card)) {
            subjects.push({ key: `bankCard:${card}`, name: card, cards: new Set([card]), fallback: true });
        }
    });
    return subjects;
}

function applyFilters(
    query: Knex.QueryBuilder,
    params: Record<string, unknown>,
    availableFields: Set<string>,
): void {
    const minAmount = Math.max(0, Number(params.minAmount || 0));
    if (minAmount > 0) {
        if (availableFields.has('amount')) query.andWhereRaw('ABS(CAST(?? AS REAL)) >= ?', ['amount', minAmount]);
        else query.andWhereRaw('1 = 0');
    }
    const startDate = text(params.startDate);
    const endDate = text(params.endDate);
    if ((startDate || endDate) && !availableFields.has('transaction_time')) {
        query.andWhereRaw('1 = 0');
        return;
    }
    if (startDate) query.andWhere('transaction_time', '>=', startDate);
    if (endDate) query.andWhere('transaction_time', '<=', `${endDate} 23:59:59`);
}

function compareIds(left: BankRow, right: BankRow): number {
    const leftNumber = Number(left.id);
    const rightNumber = Number(right.id);
    if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) return leftNumber - rightNumber;
    return String(left.id).localeCompare(String(right.id));
}

function baseRow(subject: ReportSubject, section: string, rowType: string, stats: Stats): Record<string, unknown> {
    return {
        subject_key: subject.key,
        subject_name: subject.name,
        section,
        row_type: rowType,
        ...statsRow(stats),
    };
}

export async function runSystemFundAnalysisReportQuery(
    options: FundAnalysisQueryOptions,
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
    const selectedFields = SOURCE_FIELDS.filter(field => availableFields.has(field));
    const hasProfileLinks = await options.caseKnex.schema.hasTable('profile_data_links');
    const buildCountQuery = () => {
        const query = options.caseKnex(tableName);
        applySystemBankSelectionScope(query, options.caseKnex, options.selection, availableFields, hasProfileLinks);
        applyFilters(query, paramsResult.values, availableFields);
        return query;
    };
    const buildPageQueries = () => buildSystemBankSelectionQueries(
        options.caseKnex,
        tableName,
        options.selection,
        availableFields,
        hasProfileLinks,
        true,
    ).map((query) => {
        applyFilters(query, paramsResult.values, availableFields);
        return query;
    });

    const countRow = await buildCountQuery().count<{ matchedCount: number | string }>({ matchedCount: 'id' }).first();
    const matchedCount = Number(countRow?.matchedCount || 0);
    const reportSubjects = createReportSubjects(options.selection);
    const subjectByKey = new Map(reportSubjects.map(subject => [subject.key, subject]));
    const subjectByCard = new Map<string, ReportSubject>();
    const subjectByName = new Map<string, ReportSubject>();
    reportSubjects.forEach((subject) => {
        subject.cards.forEach(card => subjectByCard.set(card, subject));
        if (subject.name && !subjectByName.has(subject.name)) subjectByName.set(subject.name, subject);
    });
    const stateBySubject = new Map<string, SubjectState>();
    const getSubjectState = (subject: ReportSubject) => {
        let state = stateBySubject.get(subject.key);
        if (!state) {
            state = {
                subject,
                bankNames: new Set(),
                stats: createStats(),
                cards: new Map(),
                opponents: new Map(),
                opponentOverflow: createStats(),
                opponentOverflowRows: 0,
            };
            stateBySubject.set(subject.key, state);
        }
        return state;
    };
    reportSubjects.forEach(getSubjectState);

    let lastId = 0;
    let rowsRead = 0;
    let queryCount = 1;
    const exhaustedSources = new Set<number>();
    while (true) {
        assertNotAborted(options.signal);
        const sourceResults = await Promise.all(buildPageQueries().map(async (query, sourceIndex) => {
            if (exhaustedSources.has(sourceIndex)) return [] as BankRow[];
            queryCount += 1;
            const sourceRows = await query.select(selectedFields).andWhere('id', '>', lastId)
                .orderBy('id', 'asc').limit(SCAN_PAGE_SIZE + 1) as unknown as BankRow[];
            if (!sourceRows.length) exhaustedSources.add(sourceIndex);
            return sourceRows;
        }));
        const rowsById = new Map<string, BankRow>();
        sourceResults.flat().forEach(row => rowsById.set(`${typeof row.id}:${String(row.id)}`, row));
        const mergedRows = Array.from(rowsById.values()).sort(compareIds);
        const pageRows = mergedRows.slice(0, SCAN_PAGE_SIZE);
        if (!pageRows.length) break;

        pageRows.forEach((row) => {
            const card = cardOf(row);
            const accountName = text(row.account_name);
            let subject = subjectByCard.get(card) || subjectByName.get(accountName);
            if (!subject && reportSubjects.length === 1) subject = reportSubjects[0];
            if (!subject) {
                const key = card ? `bankCard:${card}` : `accountName:${accountName || 'unknown'}`;
                subject = subjectByKey.get(key);
                if (!subject) {
                    subject = { key, name: accountName || card || '未命名对象', cards: new Set(card ? [card] : []), fallback: true };
                    reportSubjects.push(subject);
                    subjectByKey.set(key, subject);
                }
            }
            if (card) {
                subject.cards.add(card);
                subjectByCard.set(card, subject);
            }
            if (subject.fallback && accountName) subject.name = accountName;
            if (accountName && !subjectByName.has(accountName)) subjectByName.set(accountName, subject);

            const state = getSubjectState(subject);
            updateStats(state.stats, row);
            const bankName = bankOf(row);
            if (bankName) state.bankNames.add(bankName);
            const cardKey = card || '未识别卡号';
            let cardState = state.cards.get(cardKey);
            if (!cardState) {
                cardState = createCardState(cardKey);
                state.cards.set(cardKey, cardState);
            }
            if (!cardState.bankName && bankName) cardState.bankName = bankName;
            addPurpose(cardState, row);
            updateStats(cardState.stats, row);
            if (isCashDeposit(row)) updateStats(cardState.cashDeposits, row);
            else if (direction(row) === 'in') {
                updateStats(cardState.incomingTransfers, row);
                const opponent = opponentOf(row);
                if (opponent) {
                    let incoming = cardState.incomingByOpponent.get(opponent);
                    // 超限后的新对手不再逐户建桶（incomingTransfers 总计不受影响）
                    if (!incoming && cardState.incomingByOpponent.size < MAX_TRACKED_INCOMING_OPPONENTS_PER_CARD) {
                        incoming = createStats();
                        cardState.incomingByOpponent.set(opponent, incoming);
                    }
                    if (incoming) updateStats(incoming, row);
                }
            } else if (!isCashWithdraw(row)) updateStats(cardState.outgoingTransfers, row);

            const opponent = opponentOf(row);
            if (opponent) {
                let opponentStats = state.opponents.get(opponent);
                if (!opponentStats && state.opponents.size >= MAX_TRACKED_OPPONENTS_PER_SUBJECT) {
                    // 内存硬顶：超限后的新对手并入溢出桶，金额与笔数仍计入报告
                    updateStats(state.opponentOverflow, row);
                    state.opponentOverflowRows += 1;
                } else {
                    if (!opponentStats) {
                        opponentStats = createStats();
                        state.opponents.set(opponent, opponentStats);
                    }
                    updateStats(opponentStats, row);
                }
            }
        });

        rowsRead += pageRows.length;
        const lastRowId = Number(pageRows[pageRows.length - 1].id);
        if (!Number.isSafeInteger(lastRowId) || lastRowId <= lastId) {
            throw new Error('Bank transaction table returned an invalid ID keyset cursor');
        }
        lastId = lastRowId;
        options.onProgress?.({
            percent: matchedCount ? Math.min(99, Math.round((rowsRead / matchedCount) * 100)) : 100,
            message: `正在生成资金分析报告（${rowsRead}/${matchedCount}）`,
        });
        if (mergedRows.length <= SCAN_PAGE_SIZE && sourceResults.every(rows => rows.length <= SCAN_PAGE_SIZE)) break;
    }

    const topN = Math.min(200, Math.max(10, Number(paramsResult.values.topN || 50)));
    const rows: Array<Record<string, unknown>> = [];
    reportSubjects.forEach((subject) => {
        const state = getSubjectState(subject);
        subject.cards.forEach((card) => {
            if (!state.cards.has(card)) state.cards.set(card, createCardState(card));
        });
        const sortedCards = Array.from(state.cards.values()).sort((left, right) => (
            right.stats.incomeAmount + right.stats.expenseAmount - left.stats.incomeAmount - left.stats.expenseAmount
        ));
        rows.push({
            ...baseRow(subject, '银行流水情况', 'subject_summary', state.stats),
            bank_name: Array.from(state.bankNames).join('、'),
            bank_count: state.bankNames.size,
            card_count: state.cards.size,
        });
        sortedCards.forEach(card => rows.push({
            ...baseRow(subject, '银行流水情况', 'bank_card_summary', card.stats),
            bank_name: card.bankName || '未识别银行',
            card_number: card.card,
            card_tail: cardTail(card.card),
            purpose: Array.from(card.purposes).join('、') || '未识别明确用途',
        }));

        const cashCards = sortedCards.filter(card => card.cashDeposits.transactionCount > 0);
        (cashCards.length ? cashCards : [sortedCards[0] || createCardState('')]).forEach(card => rows.push({
            ...baseRow(subject, '现金存款情况', 'cash_deposit_summary', card.cashDeposits),
            bank_name: card.bankName || '未识别银行',
            card_number: card.card,
            card_tail: cardTail(card.card),
            note: card.cashDeposits.transactionCount ? '按摘要、备注、交易类型和渠道识别现金存入' : '未发现现金存入记录',
        }));

        const opponents = Array.from(state.opponents.entries())
            .sort((left, right) => right[1].incomeAmount - left[1].incomeAmount
                || (right[1].incomeAmount + right[1].expenseAmount) - (left[1].incomeAmount + left[1].expenseAmount))
            .slice(0, topN);
        if (!opponents.length) opponents.push(['无明确交易对手', createStats()]);
        opponents.forEach(([opponent, stats]) => rows.push({
            ...baseRow(subject, '资金往来情况', 'counterparty_summary', stats),
            counterparty_name: opponent,
            note: stats.transactionCount ? '按对方户名、账号或卡号归集' : '未识别到有效交易对手',
        }));
        if (state.opponentOverflowRows > 0) {
            rows.push({
                ...baseRow(subject, '资金往来情况', 'counterparty_summary', state.opponentOverflow),
                counterparty_name: '其他交易对手（合并）',
                note: `不同对手数超过 ${MAX_TRACKED_OPPONENTS_PER_SUBJECT} 户上限，其余 ${state.opponentOverflowRows} 笔往来已合并统计`,
            });
        }

        const primary = sortedCards[0] || createCardState('');
        rows.push({
            ...baseRow(subject, '主要银行卡分析', 'primary_card_summary', primary.stats),
            bank_name: primary.bankName || '未识别银行',
            card_number: primary.card,
            card_tail: cardTail(primary.card),
            cash_deposit_count: primary.cashDeposits.transactionCount,
            cash_deposit_amount: roundMoney(primary.cashDeposits.incomeAmount),
            incoming_transfer_count: primary.incomingTransfers.transactionCount,
            incoming_transfer_amount: roundMoney(primary.incomingTransfers.incomeAmount),
            outgoing_transfer_count: primary.outgoingTransfers.transactionCount,
            outgoing_transfer_amount: roundMoney(primary.outgoingTransfers.expenseAmount),
        });
        Array.from(primary.incomingByOpponent.entries())
            .sort((left, right) => right[1].incomeAmount - left[1].incomeAmount)
            .slice(0, topN)
            .forEach(([opponent, stats]) => rows.push({
                ...baseRow(subject, '主要银行卡分析', 'primary_card_incoming', stats),
                bank_name: primary.bankName || '未识别银行',
                card_number: primary.card,
                card_tail: cardTail(primary.card),
                counterparty_name: opponent,
                note: '接受他人转账',
            }));
    });

    const indexedRows = rows.map((row, index) => ({ ...row, index: index + 1 }));
    if (indexedRows.length > options.packageDefinition.manifest.budget.maxResultRows) {
        throw new Error('[BUDGET_RESULT_ROWS] result-row budget exceeded');
    }
    const datasetId = `temp:${options.executionId}:results`;
    const definition = {
        name: 'results',
        label: '资金分析报告',
        columns: RESULT_COLUMNS.map(column => ({ ...column })),
    };
    options.onProgress?.({ percent: 100, message: '资金分析报告生成完成' });
    return {
        result: {
            summary: {
                matchedCount,
                executionMode: 'native-keyset',
                subjects: reportSubjects.map(subject => ({ key: subject.key, name: subject.name })),
                startDate: text(paramsResult.values.startDate),
                endDate: text(paramsResult.values.endDate),
            },
            datasets: [{ datasetId, name: 'results', label: '资金分析报告' }],
        },
        usage: {
            queries: queryCount,
            rowsRead,
            resultRows: indexedRows.length,
            tempStorageBytes: Buffer.byteLength(JSON.stringify(indexedRows), 'utf8'),
            datasetsCreated: 1,
            durationMs: Date.now() - startedAt,
        },
        temporaryDatasets: { [datasetId]: { definition, rows: indexedRows } },
        resultArtifact: options.resultArtifact,
        cleanup: async () => { indexedRows.length = 0; },
    };
}
