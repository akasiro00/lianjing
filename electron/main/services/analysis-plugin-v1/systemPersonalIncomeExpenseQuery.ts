import type { Knex } from 'knex';

import {
    resolveAnalysisPluginV1Params,
    type AnalysisPluginV1Package,
} from '../../../common/analysisPluginV1';
import {
    PERSONAL_INCOME_EXPENSE_CATEGORIES,
    classifyPersonalIncomeExpense,
    personalIncomeExpenseAmount,
    personalIncomeExpenseDirection,
    personalIncomeExpenseYear,
    type PersonalIncomeExpenseCategory,
} from './personalIncomeExpenseClassifier';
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

interface PersonalIncomeExpenseQueryOptions {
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

interface AggregateGroup {
    subjectKey: string;
    category: PersonalIncomeExpenseCategory;
    year: string;
    cards: Set<string>;
    transactionCount: number;
    incomeCount: number;
    incomeAmount: number;
    expenseCount: number;
    expenseAmount: number;
    rowIds: Array<string | number>;
}

const SCAN_PAGE_SIZE = 10_000;
const MAX_DRILLDOWN_IDS = 200;
const SOURCE_FIELDS = [
    'id', 'account_name', 'account', 'card_number', 'debit_credit_flag',
    'transaction_type', 'transaction_time', 'amount', 'opponent_name',
    'opponent_account', 'opponent_bank', 'summary', 'remark', 'merchant',
    'subject_name', 'trading_outlet', 'channel',
];

const RESULT_COLUMNS = [
    { key: 'index', label: '序号', type: 'number' },
    { key: 'subject_key', label: '分析对象标识', type: 'text' },
    { key: 'subject_name', label: '对象', type: 'text' },
    { key: 'card_number', label: '卡号/账号', type: 'text' },
    { key: 'category', label: '收支类别', type: 'text' },
    { key: 'year', label: '年份', type: 'text' },
    { key: 'transaction_count', label: '交易笔数', type: 'number' },
    { key: 'income_count', label: '收入笔数', type: 'number' },
    { key: 'income_amount', label: '合计收入', type: 'currency' },
    { key: 'income_ratio', label: '收入占比', type: 'percent' },
    { key: 'expense_count', label: '支出笔数', type: 'number' },
    { key: 'expense_amount', label: '合计支出', type: 'currency' },
    { key: 'expense_ratio', label: '支出占比', type: 'percent' },
    { key: 'total_amount', label: '合计金额', type: 'currency' },
    { key: 'net_amount', label: '净额', type: 'currency' },
    { key: 'row_ids', label: '流水 ID 列表', type: 'text' },
] as const;

function text(value: unknown): string {
    return value === null || value === undefined ? '' : String(value).trim();
}

function assertNotAborted(signal?: AbortSignal): void {
    if (!signal?.aborted) return;
    throw signal.reason instanceof Error ? signal.reason : new Error('Analysis execution cancelled');
}

function createReportSubjects(selection: AnalysisPluginV1Selection): ReportSubject[] {
    const selectedCards = new Set(selection.bankCards.map(text).filter(Boolean));
    const claimedCards = new Set<string>();
    const subjects = selection.subjects.map((subject, index) => {
        const cards = new Set((subject.bankCards || [])
            .map(text)
            .filter(card => selectedCards.has(card) && !claimedCards.has(card)));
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

function compareIds(left: Record<string, unknown>, right: Record<string, unknown>): number {
    const leftNumber = Number(left.id);
    const rightNumber = Number(right.id);
    if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) return leftNumber - rightNumber;
    return String(left.id).localeCompare(String(right.id));
}

export async function runSystemPersonalIncomeExpenseQuery(
    options: PersonalIncomeExpenseQueryOptions,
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
        applySystemBankSelectionScope(
            query,
            options.caseKnex,
            options.selection,
            availableFields,
            hasProfileLinks,
        );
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

    const countRow = await buildCountQuery()
        .count<{ matchedCount: number | string }>({ matchedCount: 'id' })
        .first();
    assertNotAborted(options.signal);
    const matchedCount = Number(countRow?.matchedCount || 0);
    const reportSubjects = createReportSubjects(options.selection);
    const subjectByKey = new Map(reportSubjects.map(subject => [subject.key, subject]));
    const subjectByCard = new Map<string, ReportSubject>();
    const subjectByName = new Map<string, ReportSubject>();
    reportSubjects.forEach((subject) => {
        subject.cards.forEach(card => subjectByCard.set(card, subject));
        if (subject.name && !subjectByName.has(subject.name)) subjectByName.set(subject.name, subject);
    });
    const subjectOrder = new Map(reportSubjects.map((subject, index) => [subject.key, index]));
    const groups = new Map<string, AggregateGroup>();
    let lastId = 0;
    let rowsRead = 0;
    let queryCount = 1;
    const exhaustedSources = new Set<number>();

    while (true) {
        assertNotAborted(options.signal);
        const pageQueries = buildPageQueries();
        const sourceResults = await Promise.all(pageQueries.map(async (query, sourceIndex) => {
            if (exhaustedSources.has(sourceIndex)) return { sourceIndex, rows: [] as Array<Record<string, unknown>> };
            queryCount += 1;
            const rows = await query
                .select(selectedFields)
                .andWhere('id', '>', lastId)
                .orderBy('id', 'asc')
                .limit(SCAN_PAGE_SIZE + 1) as unknown as Array<Record<string, unknown>>;
            if (rows.length === 0) exhaustedSources.add(sourceIndex);
            return { sourceIndex, rows };
        }));
        assertNotAborted(options.signal);
        const sourcePages = sourceResults.map(result => result.rows);
        const rowsById = new Map<string, Record<string, unknown>>();
        sourcePages.flat().forEach(row => rowsById.set(`${typeof row.id}:${String(row.id)}`, row));
        const mergedRows = Array.from(rowsById.values()).sort(compareIds);
        const pageRows = mergedRows.slice(0, SCAN_PAGE_SIZE);
        if (pageRows.length === 0) break;

        for (const row of pageRows) {
            const card = text(row.card_number || row.account);
            const accountName = text(row.account_name);
            let subject = subjectByCard.get(card) || subjectByName.get(accountName);
            if (!subject && reportSubjects.length === 1) subject = reportSubjects[0];
            if (!subject) {
                const key = card ? `bankCard:${card}` : `accountName:${accountName || 'unknown'}`;
                subject = subjectByKey.get(key);
                if (!subject) {
                    subject = {
                        key,
                        name: accountName || card || '未命名对象',
                        cards: new Set(card ? [card] : []),
                        fallback: true,
                    };
                    reportSubjects.push(subject);
                    subjectByKey.set(key, subject);
                    subjectOrder.set(key, subjectOrder.size);
                }
            }
            if (card) {
                subject.cards.add(card);
                subjectByCard.set(card, subject);
            }
            if (subject.fallback && accountName && subject.name !== accountName) subject.name = accountName;
            if (accountName && !subjectByName.has(accountName)) subjectByName.set(accountName, subject);

            const category = classifyPersonalIncomeExpense(row);
            const year = personalIncomeExpenseYear(row.transaction_time);
            const groupKey = `${subject.key}\u0000${category}\u0000${year}`;
            let group = groups.get(groupKey);
            if (!group) {
                group = {
                    subjectKey: subject.key,
                    category,
                    year,
                    cards: new Set<string>(),
                    transactionCount: 0,
                    incomeCount: 0,
                    incomeAmount: 0,
                    expenseCount: 0,
                    expenseAmount: 0,
                    rowIds: [],
                };
                groups.set(groupKey, group);
            }
            const amount = personalIncomeExpenseAmount(row.amount);
            group.transactionCount += 1;
            if (card) group.cards.add(card);
            if (group.rowIds.length < MAX_DRILLDOWN_IDS
                && (typeof row.id === 'number' || typeof row.id === 'string')) group.rowIds.push(row.id);
            if (personalIncomeExpenseDirection(row) === 'out') {
                group.expenseCount += 1;
                group.expenseAmount += amount;
            } else {
                group.incomeCount += 1;
                group.incomeAmount += amount;
            }
        }

        rowsRead += pageRows.length;
        const lastRowId = Number(pageRows[pageRows.length - 1].id);
        if (!Number.isSafeInteger(lastRowId) || lastRowId <= lastId) {
            throw new Error('Bank transaction table returned an invalid ID keyset cursor');
        }
        lastId = lastRowId;
        options.onProgress?.({
            percent: matchedCount > 0 ? Math.min(99, Math.round((rowsRead / matchedCount) * 100)) : 100,
            message: `正在归纳个人收支规律（${rowsRead}/${matchedCount}）`,
        });
        const hasMore = mergedRows.length > SCAN_PAGE_SIZE
            || sourcePages.some(rows => rows.length > SCAN_PAGE_SIZE);
        if (!hasMore) break;
    }

    const categoryTotals = new Map<string, { income: number; expense: number }>();
    groups.forEach((group) => {
        const key = `${group.subjectKey}\u0000${group.category}`;
        const totals = categoryTotals.get(key) || { income: 0, expense: 0 };
        totals.income += group.incomeAmount;
        totals.expense += group.expenseAmount;
        categoryTotals.set(key, totals);
    });
    const categoryIndex = new Map(PERSONAL_INCOME_EXPENSE_CATEGORIES.map((category, index) => [category, index]));
    const rows = Array.from(groups.values())
        .sort((left, right) => (
            (subjectOrder.get(left.subjectKey) ?? Number.MAX_SAFE_INTEGER)
                - (subjectOrder.get(right.subjectKey) ?? Number.MAX_SAFE_INTEGER)
            || (categoryIndex.get(left.category) ?? Number.MAX_SAFE_INTEGER)
                - (categoryIndex.get(right.category) ?? Number.MAX_SAFE_INTEGER)
            || (left.year === '未知' ? 1 : right.year === '未知' ? -1 : left.year.localeCompare(right.year))
        ))
        .map((group, index) => {
            const subject = subjectByKey.get(group.subjectKey);
            const totals = categoryTotals.get(`${group.subjectKey}\u0000${group.category}`) || { income: 0, expense: 0 };
            return {
                index: index + 1,
                subject_key: group.subjectKey,
                subject_name: subject?.name || '未命名对象',
                card_number: Array.from(group.cards).join('、'),
                category: group.category,
                year: group.year,
                transaction_count: group.transactionCount,
                income_count: group.incomeCount,
                income_amount: Number(group.incomeAmount.toFixed(2)),
                income_ratio: totals.income > 0 ? group.incomeAmount / totals.income : 0,
                expense_count: group.expenseCount,
                expense_amount: Number(group.expenseAmount.toFixed(2)),
                expense_ratio: totals.expense > 0 ? group.expenseAmount / totals.expense : 0,
                total_amount: Number((group.incomeAmount + group.expenseAmount).toFixed(2)),
                net_amount: Number((group.incomeAmount - group.expenseAmount).toFixed(2)),
                row_ids: JSON.stringify(group.rowIds),
            };
        });
    if (rows.length > options.packageDefinition.manifest.budget.maxResultRows) {
        throw new Error('[BUDGET_RESULT_ROWS] result-row budget exceeded');
    }
    const datasetId = `temp:${options.executionId}:results`;
    const definition = {
        name: 'results',
        label: '个人收支规律',
        columns: RESULT_COLUMNS.map(column => ({ ...column })),
    };
    options.onProgress?.({ percent: 100, message: '个人收支规律分析完成' });

    return {
        result: {
            summary: {
                matchedCount,
                subjects: reportSubjects.map(subject => ({ key: subject.key, name: subject.name })),
            },
            datasets: [{ datasetId, name: 'results', label: '个人收支规律' }],
        },
        usage: {
            queries: queryCount,
            rowsRead,
            resultRows: rows.length,
            tempStorageBytes: Buffer.byteLength(JSON.stringify(rows), 'utf8'),
            datasetsCreated: 1,
            durationMs: Date.now() - startedAt,
        },
        temporaryDatasets: { [datasetId]: { definition, rows } },
        resultArtifact: options.resultArtifact,
        cleanup: async () => { rows.length = 0; },
    };
}
