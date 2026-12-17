import type { Knex } from 'knex';

import { resolveAnalysisPluginV1Params } from '../../../common/analysisPluginV1';
import { transactionDirectionOrDefault } from '../../../common/transactionDirection';
import type { AnalysisPluginV1PackageRunResult, AnalysisPluginV1Selection } from './analysisPluginV1PackageRunner';
import { validateAnalysisPluginV1Selection } from './analysisPluginV1PackageRunner';
import type { AnalysisPluginV1DatasetProvider } from './analysisPluginV1DatasetProvider';
import { applySystemBankSelectionScope } from './systemBankQueryScope';

interface CashWithdrawalRelationOptions {
    caseKnex: Knex;
    executionId: string;
    packageDefinition: Parameters<typeof validateAnalysisPluginV1Selection>[0];
    resultArtifact: AnalysisPluginV1PackageRunResult['resultArtifact'];
    selection: AnalysisPluginV1Selection;
    params?: Record<string, unknown>;
    signal?: AbortSignal;
    onProgress?: (progress: { percent: number; message?: string }) => void;
}

interface SubjectRef {
    id: string;
    label: string;
}

interface BaseEvent {
    row: Record<string, unknown>;
    id: string | number;
    subject: SubjectRef;
    timestamp: number;
    amount: number;
    confidence?: 'high' | 'medium' | 'low';
    score?: number;
    reasons: string[];
}

interface TransferEvent extends BaseEvent {
    counterpartyUnknown: boolean;
    targetSubjectId: string | null;
}

interface RelationRow {
    [key: string]: string | number;
    relation_type: string;
    transfer_subject: string;
    transfer_card: string;
    transfer_time: string;
    transfer_amount: number;
    transfer_opponent: string;
    cash_subject: string;
    cash_card: string;
    cash_time: string;
    cash_amount: number;
    time_diff_minutes: number;
    amount_diff: number;
    confidence: string;
    risk_score: number;
    reason: string;
    row_ids: string;
}

const RESULT_TABLE = 'analysis_cash_withdrawal_relation_results';
const STALE_RESULT_AGE_MS = 24 * 60 * 60 * 1_000;
const SCAN_PAGE_SIZE = 5_000;
const RESULT_INSERT_BATCH_SIZE = 250;
const resultTableReady = new WeakMap<Knex, Promise<void>>();
const SOURCE_FIELDS = [
    'id', 'account_name', 'account', 'card_number', 'debit_credit_flag', 'transaction_type',
    'transaction_time', 'amount', 'opponent_name', 'opponent_card_number', 'opponent_account',
    'summary', 'remark', 'channel', 'bank_name', 'merchant',
] as const;
const RESULT_COLUMNS = [
    { key: 'relation_type', label: '关联类型', type: 'text' },
    { key: 'transfer_subject', label: '转出主体', type: 'text' },
    { key: 'transfer_card', label: '转出卡号', type: 'text' },
    { key: 'transfer_time', label: '转出时间', type: 'datetime' },
    { key: 'transfer_amount', label: '转出金额', type: 'currency' },
    { key: 'transfer_opponent', label: '转出对方', type: 'text' },
    { key: 'cash_subject', label: '取现主体', type: 'text' },
    { key: 'cash_card', label: '取现卡号', type: 'text' },
    { key: 'cash_time', label: '取现时间', type: 'datetime' },
    { key: 'cash_amount', label: '取现金额', type: 'currency' },
    { key: 'time_diff_minutes', label: '时间差（分钟）', type: 'number' },
    { key: 'amount_diff', label: '金额差', type: 'currency' },
    { key: 'confidence', label: '置信度', type: 'text' },
    { key: 'risk_score', label: '风险分', type: 'number' },
    { key: 'reason', label: '识别依据', type: 'text' },
    { key: 'row_ids', label: '流水ID', type: 'text' },
] as const;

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
    // 纯日期串 'YYYY-MM-DD' 直接 new Date 会按 UTC 解析，与其他格式（本地时区）基准不一致，
    // 影响 same_day 窗口判定；统一转 '/' 分隔按本地时区解析，带 T 的 ISO 格式保持原样
    const parsed = new Date(source.includes('T') ? source : source.replace(/-/g, '/')).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
}

function isOutTransaction(row: Record<string, unknown>): boolean {
    // 统一方向判定（审查报告 L-5）；原实现只做整串匹配，"现金支取"之类的标志落到金额符号，正数一律当成收入
    return transactionDirectionOrDefault(row.debit_credit_flag || row.transaction_type, row.amount, 'in') === 'out';
}

function includesAny(value: string, keywords: string[]): boolean {
    const normalized = value.toLowerCase();
    return keywords.some(keyword => normalized.includes(keyword.toLowerCase()));
}

function detectCashWithdrawal(row: Record<string, unknown>): {
    isCash: boolean;
    score: number;
    confidence: 'high' | 'medium' | 'low';
    reasons: string[];
} {
    if (!isOutTransaction(row)) {
        return { isCash: false, score: 0, confidence: 'low', reasons: ['非支出方向'] };
    }
    const value = [
        row.transaction_type, row.debit_credit_flag, row.summary, row.remark,
        row.channel, row.bank_name, row.merchant,
    ].map(toText).join(' ');
    const strong = ['取现', '现金支取', '现金取款', '支取现金', 'ATM取款', 'ATM取现', '柜面取现', '现支', '现金业务'];
    const medium = ['ATM', '自助设备', '自动柜员', '柜台', '柜面', '网点'];
    const excluded = ['POS', '消费', '扫码', '转账', '代付', '还款', '手续费', '网上银行', '快捷支付', '支付宝', '微信', '财付通', '证券', '基金', '理财'];
    if (includesAny(value, excluded)) {
        return { isCash: false, score: 0, confidence: 'low', reasons: ['命中非取现排除词'] };
    }
    let score = 0;
    const reasons: string[] = [];
    if (includesAny(value, strong)) {
        score += 70;
        reasons.push('命中高置信取现关键词');
    }
    if (includesAny(value, medium)) {
        score += 35;
        reasons.push('命中ATM/柜面/网点等渠道特征');
    }
    const counterpartyUnknown = !toText(row.opponent_name)
        && !toText(row.opponent_account)
        && !toText(row.opponent_card_number);
    if (counterpartyUnknown) {
        score += 15;
        reasons.push('对方账户信息为空');
    }
    if (toAmount(row.amount) > 0) {
        score += 10;
        reasons.push('存在有效支出金额');
    }
    const confidence = score >= 80 ? 'high' : score >= 55 ? 'medium' : 'low';
    return {
        isCash: score >= 45,
        score,
        confidence,
        reasons: reasons.length ? reasons : ['支出方向但取现特征较弱'],
    };
}

function uniqueText(values: string[]): string[] {
    return Array.from(new Set(values.filter(Boolean)));
}

function normalizedId(value: unknown): string {
    return String(value ?? '').trim();
}

function eventCard(event: BaseEvent): string {
    return toText(event.row.card_number || event.row.account) || '-';
}

function eventOpponent(event: BaseEvent): string {
    const name = toText(event.row.opponent_name);
    const account = toText(event.row.opponent_account || event.row.opponent_card_number);
    return name && account ? `${name} / ${account}` : name || account || '对方未知';
}

function lowerBound<T extends { timestamp: number }>(events: T[], value: number): number {
    let left = 0;
    let right = events.length;
    while (left < right) {
        const middle = (left + right) >>> 1;
        if (events[middle].timestamp < value) left = middle + 1;
        else right = middle;
    }
    return left;
}

function timeBounds(anchor: number, mode: string, windowMs: number, reverse = false): [number, number] {
    if (mode === 'same_day') {
        const start = new Date(anchor);
        start.setHours(0, 0, 0, 0);
        return [start.getTime(), start.getTime() + 24 * 60 * 60 * 1_000 - 1];
    }
    if (mode === 'around') return [anchor - windowMs, anchor + windowMs];
    return reverse ? [anchor - windowMs, anchor] : [anchor, anchor + windowMs];
}

function lowerBoundNumber(values: number[], value: number): number {
    let left = 0;
    let right = values.length;
    while (left < right) {
        const middle = (left + right) >>> 1;
        if (values[middle] < value) left = middle + 1;
        else right = middle;
    }
    return left;
}

function upperBoundNumber(values: number[], value: number): number {
    let left = 0;
    let right = values.length;
    while (left < right) {
        const middle = (left + right) >>> 1;
        if (values[middle] <= value) left = middle + 1;
        else right = middle;
    }
    return left;
}

class FenwickTree {
    private readonly values: number[];

    constructor(size: number) {
        this.values = new Array(size + 1).fill(0);
    }

    add(index: number, value: number): void {
        for (let current = index; current < this.values.length; current += current & -current) {
            this.values[current] += value;
        }
    }

    prefix(count: number): number {
        let total = 0;
        for (let current = count; current > 0; current -= current & -current) total += this.values[current];
        return total;
    }
}

interface SingleRelationCountQuery {
    transfer: TransferEvent;
    start: number;
    end: number;
    minAmount: number;
    maxAmount: number;
    count: number;
}

function countAmountTimeWindows(events: BaseEvent[], queries: SingleRelationCountQuery[]): void {
    if (!events.length || !queries.length) return;
    const grouped = new Map<number, BaseEvent[]>();
    events.forEach((event) => {
        if (!grouped.has(event.amount)) grouped.set(event.amount, []);
        grouped.get(event.amount)!.push(event);
    });
    const amounts = Array.from(grouped.keys()).sort((left, right) => left - right);
    const buckets = amounts.map(amount => grouped.get(amount)!);
    const ranges = queries.map(query => ({
        query,
        from: lowerBoundNumber(amounts, query.minAmount),
        to: upperBoundNumber(amounts, query.maxAmount),
    }));
    const bucketLookups = ranges.reduce((sum, range) => sum + range.to - range.from, 0);
    if (bucketLookups <= Math.max(100_000, queries.length * 32)) {
        ranges.forEach(({ query, from, to }) => {
            for (let index = from; index < to; index += 1) {
                const bucket = buckets[index];
                query.count += lowerBound(bucket, query.end + 1) - lowerBound(bucket, query.start);
            }
        });
        return;
    }

    const amountPositions = new Map(amounts.map((amount, index) => [amount, index + 1]));
    const rangeCount = (tree: FenwickTree, query: SingleRelationCountQuery) => {
        const from = lowerBoundNumber(amounts, query.minAmount);
        const to = upperBoundNumber(amounts, query.maxAmount);
        return tree.prefix(to) - tree.prefix(from);
    };

    let tree = new FenwickTree(amounts.length);
    let eventIndex = 0;
    for (const query of queries.slice().sort((left, right) => left.end - right.end)) {
        while (eventIndex < events.length && events[eventIndex].timestamp <= query.end) {
            tree.add(amountPositions.get(events[eventIndex].amount)!, 1);
            eventIndex += 1;
        }
        query.count += rangeCount(tree, query);
    }

    tree = new FenwickTree(amounts.length);
    eventIndex = 0;
    for (const query of queries.slice().sort((left, right) => left.start - right.start)) {
        while (eventIndex < events.length && events[eventIndex].timestamp < query.start) {
            tree.add(amountPositions.get(events[eventIndex].amount)!, 1);
            eventIndex += 1;
        }
        query.count -= rangeCount(tree, query);
    }
}

function countSingleRelations(
    transfers: TransferEvent[],
    cashEvents: BaseEvent[],
    cashBySubject: Map<string, BaseEvent[]>,
    tolerance: number,
    mode: string,
    windowMs: number,
): { counts: Map<TransferEvent, number>; total: number } {
    const grouped = new Map<BaseEvent[], SingleRelationCountQuery[]>();
    const counts = new Map<TransferEvent, number>();
    for (const transfer of transfers) {
        const source = transfer.targetSubjectId ? cashBySubject.get(transfer.targetSubjectId) : cashEvents;
        if (!source?.length) {
            counts.set(transfer, 0);
            continue;
        }
        const [start, end] = timeBounds(transfer.timestamp, mode, windowMs);
        const query: SingleRelationCountQuery = {
            transfer,
            start,
            end,
            minAmount: transfer.amount - tolerance,
            maxAmount: transfer.amount + tolerance,
            count: 0,
        };
        if (!grouped.has(source)) grouped.set(source, []);
        grouped.get(source)!.push(query);
    }
    grouped.forEach((queries, events) => {
        countAmountTimeWindows(events, queries);
        queries.forEach(query => counts.set(query.transfer, query.count));
    });
    return { counts, total: Array.from(counts.values()).reduce((sum, count) => sum + count, 0) };
}

interface AmountTimeIndex<T extends BaseEvent> {
    events: T[];
    amounts: number[];
    buckets: T[][];
}

function buildAmountTimeIndex<T extends BaseEvent>(events: T[]): AmountTimeIndex<T> {
    const grouped = new Map<number, T[]>();
    events.forEach((event) => {
        if (!grouped.has(event.amount)) grouped.set(event.amount, []);
        grouped.get(event.amount)!.push(event);
    });
    const amounts = Array.from(grouped.keys()).sort((left, right) => left - right);
    return { events, amounts, buckets: amounts.map(amount => grouped.get(amount)!) };
}

function compareEventDistance<T extends BaseEvent>(left: T, right: T, anchor: number): number {
    return Math.abs(left.timestamp - anchor) - Math.abs(right.timestamp - anchor)
        || left.timestamp - right.timestamp
        || normalizedId(left.id).localeCompare(normalizedId(right.id));
}

function nearestEventsByTime<T extends BaseEvent>(
    events: T[],
    start: number,
    end: number,
    anchor: number,
    limit: number,
    predicate: (event: T) => boolean = () => true,
): T[] {
    const from = lowerBound(events, start);
    const to = lowerBound(events, end + 1);
    let right = lowerBound(events, anchor);
    let left = right - 1;
    const output: T[] = [];
    while (output.length < limit && (left >= from || right < to)) {
        let candidate: T;
        if (left < from) candidate = events[right++];
        else if (right >= to) candidate = events[left--];
        else if (compareEventDistance(events[left], events[right], anchor) <= 0) candidate = events[left--];
        else candidate = events[right++];
        if (predicate(candidate)) output.push(candidate);
    }
    return output;
}

interface DistanceHeapItem<T extends BaseEvent> {
    event: T;
    bucket: T[];
    index: number;
    step: -1 | 1;
    stop: number;
}

function heapPush<T extends BaseEvent>(
    heap: DistanceHeapItem<T>[],
    item: DistanceHeapItem<T>,
    anchor: number,
): void {
    heap.push(item);
    let index = heap.length - 1;
    while (index > 0) {
        const parent = (index - 1) >>> 1;
        if (compareEventDistance(heap[parent].event, item.event, anchor) <= 0) break;
        heap[index] = heap[parent];
        index = parent;
    }
    heap[index] = item;
}

function heapPop<T extends BaseEvent>(heap: DistanceHeapItem<T>[], anchor: number): DistanceHeapItem<T> | undefined {
    const first = heap[0];
    const last = heap.pop();
    if (!first || !last || !heap.length) return first;
    let index = 0;
    while (true) {
        const left = index * 2 + 1;
        if (left >= heap.length) break;
        const right = left + 1;
        const child = right < heap.length
            && compareEventDistance(heap[right].event, heap[left].event, anchor) < 0 ? right : left;
        if (compareEventDistance(last.event, heap[child].event, anchor) <= 0) break;
        heap[index] = heap[child];
        index = child;
    }
    heap[index] = last;
    return first;
}

function nearestMatchingEvents<T extends BaseEvent>(
    index: AmountTimeIndex<T>,
    targetAmount: number,
    tolerance: number,
    start: number,
    end: number,
    anchor: number,
    limit: number,
): T[] {
    if (limit <= 0) return [];
    const amountFrom = lowerBoundNumber(index.amounts, targetAmount - tolerance);
    const amountTo = upperBoundNumber(index.amounts, targetAmount + tolerance);
    const amountBucketCount = amountTo - amountFrom;
    if (amountBucketCount > 4_096) {
        return nearestEventsByTime(
            index.events,
            start,
            end,
            anchor,
            limit,
            event => Math.abs(event.amount - targetAmount) <= tolerance,
        );
    }

    const heap: DistanceHeapItem<T>[] = [];
    for (let amountIndex = amountFrom; amountIndex < amountTo; amountIndex += 1) {
        const bucket = index.buckets[amountIndex];
        const from = lowerBound(bucket, start);
        const to = lowerBound(bucket, end + 1);
        const pivot = lowerBound(bucket, anchor);
        if (pivot - 1 >= from) {
            heapPush(heap, { event: bucket[pivot - 1], bucket, index: pivot - 1, step: -1, stop: from - 1 }, anchor);
        }
        if (pivot < to) heapPush(heap, { event: bucket[pivot], bucket, index: pivot, step: 1, stop: to }, anchor);
    }
    const output: T[] = [];
    while (output.length < limit) {
        const item = heapPop(heap, anchor);
        if (!item) break;
        output.push(item.event);
        const nextIndex = item.index + item.step;
        if (nextIndex !== item.stop) {
            heapPush(heap, { ...item, event: item.bucket[nextIndex], index: nextIndex }, anchor);
        }
    }
    return output;
}

function nearestEventsByAmount<T extends BaseEvent>(
    index: AmountTimeIndex<T>,
    targetAmount: number,
    start: number,
    end: number,
    limit: number,
    predicate: (event: T) => boolean = () => true,
): T[] {
    const insertion = lowerBoundNumber(index.amounts, targetAmount);
    let left = insertion - 1;
    let right = insertion;
    const output: T[] = [];
    while (output.length < limit && (left >= 0 || right < index.amounts.length)) {
        const leftDistance = left >= 0 ? Math.abs(index.amounts[left] - targetAmount) : Number.POSITIVE_INFINITY;
        const rightDistance = right < index.amounts.length ? Math.abs(index.amounts[right] - targetAmount) : Number.POSITIVE_INFINITY;
        const distance = Math.min(leftDistance, rightDistance);
        const bucketIndexes: number[] = [];
        if (leftDistance === distance) bucketIndexes.push(left--);
        if (rightDistance === distance) bucketIndexes.push(right++);
        const candidates: T[] = [];
        for (const bucketIndex of bucketIndexes) {
            const bucket = index.buckets[bucketIndex];
            const from = lowerBound(bucket, start);
            const to = lowerBound(bucket, end + 1);
            for (let eventIndex = from; eventIndex < to; eventIndex += 1) {
                if (predicate(bucket[eventIndex])) candidates.push(bucket[eventIndex]);
                if (candidates.length >= limit) break;
            }
        }
        candidates.sort((a, b) => a.timestamp - b.timestamp || normalizedId(a.id).localeCompare(normalizedId(b.id)));
        output.push(...candidates.slice(0, limit - output.length));
    }
    return output;
}

function isWithinWindow(transferAt: number, cashAt: number, mode: string, windowMs: number): boolean {
    if (mode === 'same_day') {
        const left = new Date(transferAt);
        const right = new Date(cashAt);
        return left.getFullYear() === right.getFullYear()
            && left.getMonth() === right.getMonth()
            && left.getDate() === right.getDate();
    }
    const diff = cashAt - transferAt;
    return mode === 'around' ? Math.abs(diff) <= windowMs : diff >= 0 && diff <= windowMs;
}

function findAmountCombinations<T extends { amount: number }>(
    events: T[],
    targetAmount: number,
    tolerance: number,
    maxItems = 8,
    maxResults = 5,
): T[][] {
    const candidates = events.slice()
        .sort((left, right) => Math.abs(left.amount - targetAmount) - Math.abs(right.amount - targetAmount))
        .slice(0, maxItems);
    const results: T[][] = [];
    const walk = (startIndex: number, selected: T[], sum: number) => {
        if (results.length >= maxResults) return;
        if (selected.length > 1 && Math.abs(sum - targetAmount) <= tolerance) {
            results.push(selected.slice());
            return;
        }
        if (sum > targetAmount + tolerance) return;
        for (let index = startIndex; index < candidates.length; index += 1) {
            selected.push(candidates[index]);
            walk(index + 1, selected, sum + candidates[index].amount);
            selected.pop();
        }
    };
    walk(0, [], 0);
    return results;
}

function buildNearbyCombinations(
    anchor: TransferEvent,
    anchorIndex: number,
    transfers: TransferEvent[],
    windowMs: number,
): TransferEvent[][] {
    const candidates: TransferEvent[] = [];
    for (let index = anchorIndex + 1; index < transfers.length && candidates.length < 7; index += 1) {
        if (transfers[index].timestamp > anchor.timestamp + windowMs) break;
        candidates.push(transfers[index]);
    }
    const results: TransferEvent[][] = [];
    const walk = (startIndex: number, selected: TransferEvent[]) => {
        if (results.length >= 8) return;
        if (selected.length >= 2) results.push(selected.slice());
        if (selected.length >= 3) return;
        for (let index = startIndex; index < candidates.length; index += 1) {
            selected.push(candidates[index]);
            walk(index + 1, selected);
            selected.pop();
        }
    };
    walk(0, [anchor]);
    return results;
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
                    table.index(['execution_id', 'position'], 'idx_cash_relation_result_page');
                    table.index(['created_at'], 'idx_cash_relation_result_created');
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

function buildSubjectMaps(
    selection: AnalysisPluginV1Selection,
    ownerByCard: Map<string, string>,
): { subjectByCard: Map<string, SubjectRef>; subjectByName: Map<string, SubjectRef> } {
    const selectedCards = new Set(selection.bankCards.map(toText).filter(Boolean));
    const subjectByCard = new Map<string, SubjectRef>();
    selection.subjects.forEach((subject) => {
        const id = normalizedId(subject.id) || toText(subject.name);
        if (!id) return;
        const mapped = { id, label: toText(subject.name) || id };
        (subject.bankCards || []).forEach((card) => {
            const normalizedCard = toText(card);
            if (selectedCards.has(normalizedCard) && !subjectByCard.has(normalizedCard)) {
                subjectByCard.set(normalizedCard, mapped);
            }
        });
    });
    selectedCards.forEach((card) => {
        if (!subjectByCard.has(card)) {
            subjectByCard.set(card, { id: `card:${card}`, label: ownerByCard.get(card) || card });
        }
    });
    const subjectByName = new Map<string, SubjectRef>();
    subjectByCard.forEach((subject) => {
        if (subject.label && !subjectByName.has(subject.label)) subjectByName.set(subject.label, subject);
    });
    return { subjectByCard, subjectByName };
}

function targetSubject(
    row: Record<string, unknown>,
    subjectByCard: Map<string, SubjectRef>,
    subjectByName: Map<string, SubjectRef>,
): SubjectRef | null {
    for (const value of [row.opponent_card_number, row.opponent_account]) {
        const subject = subjectByCard.get(toText(value));
        if (subject) return subject;
    }
    return subjectByName.get(toText(row.opponent_name)) || null;
}

function canTransferMatchSubject(transfer: TransferEvent, cashSubjectId: string): boolean {
    return transfer.counterpartyUnknown || transfer.targetSubjectId === cashSubjectId;
}

function allowedCashSubjects(transfers: TransferEvent[]): Set<string> | null {
    const known = new Set(transfers
        .filter(transfer => !transfer.counterpartyUnknown && transfer.targetSubjectId)
        .map(transfer => transfer.targetSubjectId as string));
    return known.size === 1 ? known : null;
}

function groupCashEventsBySubject(cashEvents: BaseEvent[]): Map<string, BaseEvent[]> {
    const grouped = new Map<string, BaseEvent[]>();
    cashEvents.forEach((event) => {
        if (!grouped.has(event.subject.id)) grouped.set(event.subject.id, []);
        grouped.get(event.subject.id)!.push(event);
    });
    return grouped;
}

function makeRelationRow(
    relationType: string,
    transfers: TransferEvent[],
    cashEvents: BaseEvent[],
    tolerance: number,
    mode: string,
    windowMs: number,
    extraReasons: string[],
): RelationRow {
    const transferAmount = transfers.reduce((sum, event) => sum + event.amount, 0);
    const cashAmount = cashEvents.reduce((sum, event) => sum + event.amount, 0);
    const amountDiff = Math.abs(transferAmount - cashAmount);
    const transferTs = transfers[0]?.timestamp || 0;
    const cashTs = cashEvents[0]?.timestamp || 0;
    const timeDiffMs = transferTs && cashTs ? Math.abs(cashTs - transferTs) : Number.MAX_SAFE_INTEGER;
    const strongestCash = cashEvents.slice().sort((left, right) => Number(right.score || 0) - Number(left.score || 0))[0];
    const confidence = strongestCash?.confidence || 'medium';
    const confidenceScore = { high: 30, medium: 18, low: 8 }[confidence];
    const amountScore = Math.max(0, 30 - Math.min(30, amountDiff / Math.max(1, tolerance) * 30));
    const scoreWindowMs = mode === 'same_day' ? 24 * 60 * 60 * 1_000 : windowMs;
    const timeScore = Number.isFinite(timeDiffMs)
        ? Math.max(0, 25 - Math.min(25, timeDiffMs / Math.max(1, scoreWindowMs) * 25))
        : 0;
    const counterpartyScore = transfers.some(event => !event.counterpartyUnknown) ? 10 : 0;
    const comboPenalty = transfers.length + cashEvents.length > 2 ? 5 : 0;
    const riskScore = Math.max(0, Math.min(100, Math.round(
        confidenceScore + amountScore + timeScore + counterpartyScore - comboPenalty,
    )));
    const rowIds = Array.from(new Map([...transfers, ...cashEvents]
        .map(event => [normalizedId(event.id), event.id])).values());
    return {
        relation_type: relationType,
        transfer_subject: transfers.map(event => event.subject.label).join(' + '),
        transfer_card: transfers.map(eventCard).join(' / '),
        transfer_time: transfers.map(event => toText(event.row.transaction_time)).join(' / '),
        transfer_amount: Number(transferAmount.toFixed(2)),
        transfer_opponent: transfers.map(eventOpponent).join(' / '),
        cash_subject: cashEvents.map(event => event.subject.label).join(' + '),
        cash_card: cashEvents.map(eventCard).join(' / '),
        cash_time: cashEvents.map(event => toText(event.row.transaction_time)).join(' / '),
        cash_amount: Number(cashAmount.toFixed(2)),
        time_diff_minutes: Number.isFinite(timeDiffMs) ? Math.round(timeDiffMs / 60_000) : 0,
        amount_diff: Number(amountDiff.toFixed(2)),
        confidence,
        risk_score: riskScore,
        reason: uniqueText([
            ...transfers.flatMap(event => event.reasons),
            ...cashEvents.flatMap(event => event.reasons),
            ...extraReasons,
        ]).join('；'),
        row_ids: JSON.stringify(rowIds),
    };
}

function buildRelations(
    transfers: TransferEvent[],
    cashEvents: BaseEvent[],
    params: Record<string, unknown>,
    maxRows: number,
    signal?: AbortSignal,
): {
    rows: RelationRow[];
    matchedCount: number;
    matchedCountIsLowerBound: boolean;
    directPaged: boolean;
    truncated: boolean;
} {
    const tolerance = Math.max(0, Number(params.amountTolerance || 0));
    const mode = toText(params.windowMode || 'after');
    const windowMs = Math.max(1, Number(params.windowHours || 24)) * 60 * 60 * 1_000;
    const enableCombination = params.enableCombination !== false;
    const rows: RelationRow[] = [];

    transfers.sort((left, right) => left.timestamp - right.timestamp || normalizedId(left.id).localeCompare(normalizedId(right.id)));
    cashEvents.sort((left, right) => left.timestamp - right.timestamp || normalizedId(left.id).localeCompare(normalizedId(right.id)));
    const cashBySubject = groupCashEventsBySubject(cashEvents);

    const singleRelations = countSingleRelations(transfers, cashEvents, cashBySubject, tolerance, mode, windowMs);
    let matchedCount = singleRelations.total;
    const directPaged = singleRelations.total >= maxRows;
    if (directPaged) {
        return {
            rows,
            matchedCount,
            matchedCountIsLowerBound: enableCombination,
            directPaged: true,
            truncated: singleRelations.total > maxRows || enableCombination,
        };
    }
    const cashIndexes = new Map<BaseEvent[], AmountTimeIndex<BaseEvent>>();
    const getCashIndex = (events: BaseEvent[]) => {
        let index = cashIndexes.get(events);
        if (!index) {
            index = buildAmountTimeIndex(events);
            cashIndexes.set(events, index);
        }
        return index;
    };

    for (const transfer of transfers) {
        assertNotAborted(signal);
        if (rows.length >= maxRows || !singleRelations.counts.get(transfer)) continue;
        const source = transfer.targetSubjectId ? cashBySubject.get(transfer.targetSubjectId) || [] : cashEvents;
        if (!source.length) continue;
        const [start, end] = timeBounds(transfer.timestamp, mode, windowMs);
        const matches = nearestMatchingEvents(
            getCashIndex(source),
            transfer.amount,
            tolerance,
            start,
            end,
            transfer.timestamp,
            maxRows - rows.length,
        );
        matches.forEach(cash => rows.push(makeRelationRow(
            '单笔转出-单笔取现',
            [transfer],
            [cash],
            tolerance,
            mode,
            windowMs,
            ['金额近似匹配', '时间窗口命中'],
        )));
    }

    if (!enableCombination) {
        rows.sort((left, right) => right.risk_score - left.risk_score
            || left.amount_diff - right.amount_diff
            || left.time_diff_minutes - right.time_diff_minutes);
        return {
            rows,
            matchedCount,
            matchedCountIsLowerBound: false,
            directPaged: false,
            truncated: matchedCount > rows.length,
        };
    }

    const pushRelation = (
        type: string,
        transferItems: TransferEvent[],
        cashItems: BaseEvent[],
        reasons: string[],
    ) => {
        const transferAmount = transferItems.reduce((sum, event) => sum + event.amount, 0);
        const cashAmount = cashItems.reduce((sum, event) => sum + event.amount, 0);
        if (Math.abs(transferAmount - cashAmount) > tolerance) return;
        matchedCount += 1;
        if (rows.length < maxRows) {
            rows.push(makeRelationRow(type, transferItems, cashItems, tolerance, mode, windowMs, reasons));
        }
    };

    for (const transfer of transfers) {
        assertNotAborted(signal);
        const source = transfer.targetSubjectId
            ? cashBySubject.get(transfer.targetSubjectId) || []
            : cashEvents;
        const [start, end] = timeBounds(transfer.timestamp, mode, windowMs);
        if (!source.length) continue;
        const candidates = nearestEventsByAmount(
            getCashIndex(source),
            transfer.amount,
            start,
            end,
            8,
            cash => normalizedId(cash.id) !== normalizedId(transfer.id)
                && canTransferMatchSubject(transfer, cash.subject.id),
        );
        findAmountCombinations(candidates, transfer.amount, tolerance).forEach(combo => {
            pushRelation('单笔转出-多笔取现', [transfer], combo, ['组合金额近似匹配', '时间窗口命中']);
        });
    }

    const transferIndexesByCashSubject = new Map<string, AmountTimeIndex<TransferEvent>>();
    cashBySubject.forEach((_events, subjectId) => {
        const matchingTransfers = transfers.filter(transfer => canTransferMatchSubject(transfer, subjectId));
        transferIndexesByCashSubject.set(subjectId, buildAmountTimeIndex(matchingTransfers));
    });

    for (const cash of cashEvents) {
        assertNotAborted(signal);
        const [start, end] = timeBounds(cash.timestamp, mode, windowMs, true);
        const transferIndex = transferIndexesByCashSubject.get(cash.subject.id);
        if (!transferIndex?.events.length) continue;
        const candidates = nearestEventsByAmount(
            transferIndex,
            cash.amount,
            start,
            end,
            8,
            transfer => normalizedId(transfer.id) !== normalizedId(cash.id)
                && isWithinWindow(transfer.timestamp, cash.timestamp, mode, windowMs),
        );
        findAmountCombinations(candidates, cash.amount, tolerance).forEach(combo => {
            pushRelation('多笔转出-单笔取现', combo, [cash], ['组合金额近似匹配', '时间窗口命中']);
        });
    }

    for (let anchorIndex = 0; anchorIndex < transfers.length; anchorIndex += 1) {
        assertNotAborted(signal);
        const anchor = transfers[anchorIndex];
        const transferCombos = buildNearbyCombinations(anchor, anchorIndex, transfers, windowMs);
        for (const transferCombo of transferCombos) {
            const transferAmount = transferCombo.reduce((sum, event) => sum + event.amount, 0);
            const allowed = allowedCashSubjects(transferCombo);
            for (const [cashSubjectId, subjectCashEvents] of cashBySubject) {
                if (allowed && !allowed.has(cashSubjectId)) continue;
                if (!transferCombo.every(transfer => canTransferMatchSubject(transfer, cashSubjectId))) continue;
                const minTransferAt = Math.min(...transferCombo.map(event => event.timestamp));
                const maxTransferAt = Math.max(...transferCombo.map(event => event.timestamp));
                const [leftStart] = timeBounds(minTransferAt, mode, windowMs);
                const [, rightEnd] = timeBounds(maxTransferAt, mode, windowMs);
                const cashCandidates = nearestEventsByAmount(
                    getCashIndex(subjectCashEvents),
                    transferAmount,
                    leftStart,
                    rightEnd,
                    8,
                    cash => transferCombo.some(transfer => isWithinWindow(transfer.timestamp, cash.timestamp, mode, windowMs)),
                );
                findAmountCombinations(cashCandidates, transferAmount, tolerance, 8, 4).forEach(cashCombo => {
                    pushRelation('多笔转出-多笔取现', transferCombo, cashCombo, ['多对多组合金额近似匹配', '时间窗口命中']);
                });
            }
        }
    }

    rows.sort((left, right) => right.risk_score - left.risk_score
        || left.amount_diff - right.amount_diff
        || left.time_diff_minutes - right.time_diff_minutes);
    return {
        rows,
        matchedCount,
        matchedCountIsLowerBound: false,
        directPaged: false,
        truncated: matchedCount > rows.length,
    };
}

function encodePosition(position: number): string {
    return Buffer.from(JSON.stringify({ position }), 'utf8').toString('base64url');
}

function decodePosition(value: string | null): number {
    if (!value) return 0;
    try {
        const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
        if (!Number.isSafeInteger(parsed.position) || parsed.position < 0) throw new Error('invalid position');
        return parsed.position;
    } catch (error) {
        throw new Error(`Invalid cash-relation cursor: ${error instanceof Error ? error.message : String(error)}`);
    }
}

interface DirectPageCursor {
    position: number;
    transferIndex: number;
    cashIndex: number;
}

function encodeDirectCursor(cursor: DirectPageCursor): string {
    return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeDirectCursor(value: string | null): DirectPageCursor {
    if (!value) return { position: 0, transferIndex: 0, cashIndex: -1 };
    try {
        const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as DirectPageCursor;
        for (const field of ['position', 'transferIndex', 'cashIndex'] as const) {
            if (!Number.isSafeInteger(parsed[field]) || parsed[field] < (field === 'cashIndex' ? -1 : 0)) {
                throw new Error(`invalid ${field}`);
            }
        }
        return parsed;
    } catch (error) {
        throw new Error(`Invalid cash-relation direct cursor: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function getDirectRelationPage(
    transfers: TransferEvent[],
    cashEvents: BaseEvent[],
    cashBySubject: Map<string, BaseEvent[]>,
    params: Record<string, unknown>,
    cursorValue: string | null,
    requestedLimit: number,
    maxRows: number,
): { rows: RelationRow[]; nextCursor: string | null } {
    const tolerance = Math.max(0, Number(params.amountTolerance || 0));
    const mode = toText(params.windowMode || 'after');
    const windowMs = Math.max(1, Number(params.windowHours || 24)) * 60 * 60 * 1_000;
    const cursor = decodeDirectCursor(cursorValue);
    const limit = Math.min(requestedLimit, maxRows - cursor.position);
    if (limit <= 0) return { rows: [], nextCursor: null };

    const rows: RelationRow[] = [];
    let { position, transferIndex, cashIndex } = cursor;
    while (rows.length < limit && transferIndex < transfers.length && position < maxRows) {
        const transfer = transfers[transferIndex];
        const source = transfer.targetSubjectId ? cashBySubject.get(transfer.targetSubjectId) || [] : cashEvents;
        const [start, end] = timeBounds(transfer.timestamp, mode, windowMs);
        let index = cashIndex >= 0 ? cashIndex : lowerBound(source, start);
        while (rows.length < limit && index < source.length && source[index].timestamp <= end) {
            const cash = source[index];
            index += 1;
            if (normalizedId(cash.id) === normalizedId(transfer.id)) continue;
            if (!canTransferMatchSubject(transfer, cash.subject.id)) continue;
            if (Math.abs(transfer.amount - cash.amount) > tolerance) continue;
            rows.push(makeRelationRow(
                '单笔转出-单笔取现',
                [transfer],
                [cash],
                tolerance,
                mode,
                windowMs,
                ['金额近似匹配', '时间窗口命中'],
            ));
            position += 1;
        }
        if (rows.length >= limit || position >= maxRows) {
            cashIndex = index;
            break;
        }
        transferIndex += 1;
        cashIndex = -1;
    }
    const hasNextPage = position < maxRows && transferIndex < transfers.length;
    return {
        rows,
        nextCursor: hasNextPage ? encodeDirectCursor({ position, transferIndex, cashIndex }) : null,
    };
}

export async function runSystemCashWithdrawalRelationQuery(
    options: CashWithdrawalRelationOptions,
): Promise<AnalysisPluginV1PackageRunResult> {
    const startedAt = Date.now();
    assertNotAborted(options.signal);
    validateAnalysisPluginV1Selection(options.packageDefinition, options.selection);
    const paramsResult = resolveAnalysisPluginV1Params(options.packageDefinition.manifest.params, options.params || {});
    if (!paramsResult.success) {
        throw new Error(`Invalid analysis plugin parameters: ${paramsResult.errors.join('; ')}`);
    }
    const columnInfo = await options.caseKnex('bank_transactions').columnInfo();
    const availableFields = new Set(Object.keys(columnInfo));
    for (const field of ['id', 'transaction_time', 'amount']) {
        if (!availableFields.has(field)) throw new Error(`Required bank field is unavailable: ${field}`);
    }
    if (!availableFields.has('card_number') && !availableFields.has('account')) {
        throw new Error('Required bank identity field is unavailable: card_number/account');
    }
    const hasProfileLinks = await options.caseKnex.schema.hasTable('profile_data_links');
    const subjectCards = new Set(options.selection.subjects.flatMap(subject => subject.bankCards || []).map(toText));
    const needsOwnerLookup = options.selection.bankCards.some(card => !subjectCards.has(toText(card)));
    let ownerRows: Array<Record<string, unknown>> = [];
    if (needsOwnerLookup) {
        const identity = textExpression(['card_number', 'account'], availableFields);
        const ownerName = textExpression(['account_name'], availableFields);
        const ownerQuery = options.caseKnex('bank_transactions')
            .select(options.caseKnex.raw(`${identity} AS card_number`))
            .select(options.caseKnex.raw(`MIN(${ownerName}) AS account_name`));
        applySystemBankSelectionScope(ownerQuery, options.caseKnex, options.selection, availableFields, hasProfileLinks);
        ownerRows = await ownerQuery.groupByRaw(identity) as unknown as Array<Record<string, unknown>>;
    }
    const ownerByCard = new Map(ownerRows.map(row => [toText(row.card_number), toText(row.account_name)]));
    const { subjectByCard, subjectByName } = buildSubjectMaps(options.selection, ownerByCard);
    const selectedFields = SOURCE_FIELDS.filter(field => availableFields.has(field));
    const confidenceLevels = new Set((paramsResult.values.confidenceLevels as unknown[] || ['high', 'medium']).map(toText));
    const transfers: TransferEvent[] = [];
    const cashEvents: BaseEvent[] = [];
    let rowsRead = 0;
    let queries = needsOwnerLookup ? 1 : 0;
    let lastId = 0;

    options.onProgress?.({ percent: 5, message: '正在扫描取现与转出候选' });
    while (true) {
        assertNotAborted(options.signal);
        const query = options.caseKnex('bank_transactions').select(selectedFields).andWhere('id', '>', lastId);
        applySystemBankSelectionScope(query, options.caseKnex, options.selection, availableFields, hasProfileLinks);
        const page = await query.orderBy('id', 'asc').limit(SCAN_PAGE_SIZE) as Array<Record<string, unknown>>;
        queries += 1;
        if (!page.length) break;
        rowsRead += page.length;
        for (const row of page) {
            const id = row.id as string | number;
            const card = toText(row.card_number || row.account);
            const subject = subjectByCard.get(card)
                || subjectByName.get(toText(row.account_name))
                || (card ? { id: `card:${card}`, label: toText(row.account_name) || card } : null);
            const timestamp = toTimestamp(row.transaction_time);
            const amount = toAmount(row.amount);
            if (!subject || !timestamp || amount <= 0 || !isOutTransaction(row)) continue;
            const cash = detectCashWithdrawal(row);
            if (cash.isCash && confidenceLevels.has(cash.confidence)) {
                cashEvents.push({ row, id, subject, timestamp, amount, confidence: cash.confidence, score: cash.score, reasons: cash.reasons });
                continue;
            }
            if (cash.isCash) continue;
            const counterpartyUnknown = !toText(row.opponent_name)
                && !toText(row.opponent_account)
                && !toText(row.opponent_card_number);
            const target = counterpartyUnknown ? null : targetSubject(row, subjectByCard, subjectByName);
            if (!counterpartyUnknown && !target) continue;
            transfers.push({
                row,
                id,
                subject,
                timestamp,
                amount,
                counterpartyUnknown,
                targetSubjectId: target?.id || null,
                reasons: ['支出转出流水', counterpartyUnknown ? '转出对方未知' : '转出对方匹配已选对象'],
            });
        }
        lastId = Number(page[page.length - 1].id || lastId);
        options.onProgress?.({
            percent: Math.min(70, 5 + Math.floor(rowsRead / 10_000)),
            message: `已扫描 ${rowsRead.toLocaleString('zh-CN')} 条流水`,
        });
        if (page.length < SCAN_PAGE_SIZE) break;
    }

    assertNotAborted(options.signal);
    options.onProgress?.({ percent: 75, message: '正在执行时间窗和组合匹配' });
    const maxRows = options.packageDefinition.manifest.budget.maxResultRows;
    const relationResult = buildRelations(
        transfers,
        cashEvents,
        paramsResult.values,
        maxRows,
        options.signal,
    );
    const directCashBySubject = relationResult.directPaged ? groupCashEventsBySubject(cashEvents) : null;

    await ensureResultTable(options.caseKnex);
    const deleteStoredRows = async () => {
        await options.caseKnex(RESULT_TABLE).where('execution_id', options.executionId).delete();
    };
    const cleanup = async () => {
        transfers.length = 0;
        cashEvents.length = 0;
        directCashBySubject?.clear();
        await deleteStoredRows();
    };
    await deleteStoredRows();
    try {
        assertNotAborted(options.signal);
        const createdAt = Date.now();
        const storedRows = relationResult.rows.map((row, index) => ({
            execution_id: options.executionId,
            position: index + 1,
            row_json: JSON.stringify(row),
            created_at: createdAt,
        }));
        if (storedRows.length) {
            await options.caseKnex.batchInsert(RESULT_TABLE, storedRows, RESULT_INSERT_BATCH_SIZE);
            queries += Math.ceil(storedRows.length / RESULT_INSERT_BATCH_SIZE);
        }
        assertNotAborted(options.signal);
        relationResult.rows.length = 0;
        if (!relationResult.directPaged) {
            transfers.length = 0;
            cashEvents.length = 0;
        }

        const datasetId = `query:${options.executionId}:results`;
        const provider: AnalysisPluginV1DatasetProvider = {
            definition: {
                name: 'results',
                label: '分析结果',
                columns: RESULT_COLUMNS.map(column => ({ ...column })),
            },
            getPage: async (cursorValue, limit) => {
                assertNotAborted(options.signal);
                if (relationResult.directPaged) {
                    return getDirectRelationPage(
                        transfers,
                        cashEvents,
                        directCashBySubject!,
                        paramsResult.values,
                        cursorValue,
                        limit,
                        maxRows,
                    );
                }
                const position = decodePosition(cursorValue);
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
                    nextCursor: hasNextPage && last ? encodePosition(last.position) : null,
                };
            },
        };
        const materializedCount = relationResult.directPaged ? maxRows : storedRows.length;
        options.onProgress?.({ percent: 100, message: '分析完成' });
        assertNotAborted(options.signal);
        return {
            result: {
                summary: {
                    matchedCount: relationResult.matchedCount,
                    materializedCount,
                    truncated: relationResult.truncated,
                    matchedCountIsLowerBound: relationResult.matchedCountIsLowerBound,
                    executionMode: relationResult.directPaged
                        ? 'native-cash-window-provider'
                        : 'native-cash-window-materialized',
                    rowsRead,
                },
                datasets: [{ datasetId, name: 'results', label: '分析结果' }],
            },
            usage: {
                queries,
                rowsRead,
                resultRows: materializedCount,
                tempStorageBytes: storedRows.reduce((sum, row) => sum + Buffer.byteLength(row.row_json, 'utf8'), 0),
                datasetsCreated: 1,
                durationMs: Date.now() - startedAt,
            },
            temporaryDatasets: {},
            datasetProviders: { [datasetId]: provider },
            resultArtifact: options.resultArtifact,
            cleanup,
        };
    } catch (error) {
        relationResult.rows.length = 0;
        await cleanup();
        throw error;
    }
}
