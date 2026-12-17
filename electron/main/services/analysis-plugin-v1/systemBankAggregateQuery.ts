import type { Knex } from 'knex';
import { transactionDirectionSql } from '../../database/transactionDirectionSql';

import { resolveAnalysisPluginV1Params } from '../../../common/analysisPluginV1';
import type { AnalysisPluginV1PackageRunResult, AnalysisPluginV1Selection } from './analysisPluginV1PackageRunner';
import { validateAnalysisPluginV1Selection } from './analysisPluginV1PackageRunner';
import type { AnalysisPluginV1DatasetProvider } from './analysisPluginV1DatasetProvider';
import { applySystemBankSelectionScope } from './systemBankQueryScope';

type NativeAggregatePluginId = 'pending_statement' | 'fund_transaction_network' | 'same_counter_transaction';

interface NativeAggregateOptions {
    caseKnex: Knex;
    executionId: string;
    pluginId: NativeAggregatePluginId;
    packageDefinition: Parameters<typeof validateAnalysisPluginV1Selection>[0];
    resultArtifact: AnalysisPluginV1PackageRunResult['resultArtifact'];
    selection: AnalysisPluginV1Selection;
    params?: Record<string, unknown>;
    signal?: AbortSignal;
    onProgress?: (progress: { percent: number; message?: string }) => void;
}

interface StoredAggregateRow {
    position: number;
    row: Record<string, string | number | boolean | null>;
}

const RESULT_TABLE = 'analysis_system_aggregate_results';
const STALE_RESULT_AGE_MS = 24 * 60 * 60 * 1_000;
const DRILLDOWN_LIMIT = 200;
const RESULT_FLUSH_SIZE = 5_000;
const RESULT_INSERT_BATCH_SIZE = 250;
const resultTableReady = new WeakMap<Knex, Promise<void>>();

const RESULT_COLUMNS = {
    pending_statement: [
        { key: 'opponent_account', label: '对方卡号/账号', type: 'text' },
        { key: 'opponent_name', label: '对方姓名', type: 'text' },
        { key: 'transaction_count', label: '总交易次数', type: 'number' },
        { key: 'total_amount', label: '总交易金额', type: 'number' },
    ],
    fund_transaction_network: [
        { key: 'index', label: '序号', type: 'number' },
        { key: 'source', label: '本方节点', type: 'text' },
        { key: 'target', label: '对方节点', type: 'text' },
        { key: 'count', label: '交易次数', type: 'number' },
        { key: 'in_amount', label: '流入金额', type: 'number' },
        { key: 'out_amount', label: '流出金额', type: 'number' },
        { key: 'total_amount', label: '合计金额', type: 'number' },
    ],
    same_counter_transaction: [
        { key: 'index', label: '序号', type: 'number' },
        { key: 'counter_code', label: '柜员/终端', type: 'text' },
        { key: 'outlet_name', label: '交易网点', type: 'text' },
        { key: 'time_range', label: '交易时间范围', type: 'text' },
        { key: 'participants', label: '涉及对象/卡', type: 'text' },
        { key: 'people_count', label: '对象数', type: 'number' },
        { key: 'transaction_count', label: '交易笔数', type: 'number' },
        { key: 'total_amount', label: '交易金额', type: 'number' },
        { key: 'max_amount', label: '最大金额', type: 'number' },
    ],
} as const;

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
        throw new Error(`Invalid aggregate cursor: ${error instanceof Error ? error.message : String(error)}`);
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
                    table.index(['execution_id', 'position'], 'idx_system_aggregate_result_page');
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

function applyCommonFilters(
    query: Knex.QueryBuilder,
    params: Record<string, unknown>,
    availableFields: Set<string>,
): void {
    if (availableFields.has('amount')) {
        query.andWhereRaw(`${amountExpression(availableFields)} >= ?`, [Math.max(0, Number(params.minAmount || 0))]);
    }
    if (availableFields.has('transaction_time')) {
        const startDate = String(params.startDate || '').trim();
        const endDate = String(params.endDate || '').trim();
        if (startDate) query.andWhere('transaction_time', '>=', startDate);
        if (endDate) query.andWhere('transaction_time', '<=', `${endDate}\uffff`);
    }
}

function createScopedQuery(
    options: NativeAggregateOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Knex.QueryBuilder {
    const query = options.caseKnex('bank_transactions');
    applySystemBankSelectionScope(query, options.caseKnex, options.selection, availableFields, hasProfileLinks);
    applyCommonFilters(query, params, availableFields);
    return query;
}

/**
 * 待调单关键词：对手户名/账号/摘要/备注任一包含任一关键词即保留（多个关键词按空格、逗号、换行分隔）。
 * 返回 false 表示设置了关键词但流水里没有可匹配的字段，结果应为空。汇总和钻取共用，保证两边笔数一致。
 */
function applyPendingKeywordFilter(
    query: Knex.QueryBuilder,
    params: Record<string, unknown>,
    availableFields: Set<string>,
): boolean {
    const keywords = String(params.keywords ?? '')
        .split(/[\s,，、;；]+/)
        .map(item => item.trim())
        .filter(Boolean)
        .slice(0, 50);
    if (!keywords.length) return true;
    const keywordFields = ['opponent_name', 'opponent_account', 'opponent_card_number', 'summary', 'remark']
        .filter(field => availableFields.has(field));
    if (!keywordFields.length) return false;
    query.andWhere(builder => {
        for (const keyword of keywords) {
            for (const field of keywordFields) {
                builder.orWhereRaw(`instr(COALESCE(??, ''), ?) > 0`, [field, keyword]);
            }
        }
    });
    return true;
}

async function aggregatePending(
    options: NativeAggregateOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Promise<StoredAggregateRow[]> {
    const account = textExpression(['opponent_account', 'opponent_card_number'], availableFields);
    const name = textExpression(['opponent_name'], availableFields);
    const key = `COALESCE(NULLIF(${account}, ''), ${name})`;
    if (key === "COALESCE(NULLIF('', ''), '')") return [];
    const query = createScopedQuery(options, availableFields, hasProfileLinks, params);
    if (!applyPendingKeywordFilter(query, params, availableFields)) return [];
    const rows = await query
        .select(options.caseKnex.raw(`${account} AS opponent_account`))
        .select(options.caseKnex.raw(`${name} AS opponent_name`))
        .count<{ transaction_count: number | string }>({ transaction_count: 'id' })
        .select(options.caseKnex.raw(`ROUND(SUM(${amountExpression(availableFields)}), 2) AS total_amount`))
        .andWhereRaw(`${key} <> ''`)
        .groupByRaw(key)
        .havingRaw('COUNT(*) >= ?', [Math.max(1, Number(params.minCount || 100))])
        .orderByRaw('COUNT(*) DESC')
        .limit(options.packageDefinition.manifest.budget.maxResultRows + 1) as unknown as Array<Record<string, unknown>>;
    return rows.map((row, index) => ({
        position: index + 1,
        row: {
            opponent_account: String(row.opponent_account || ''),
            opponent_name: String(row.opponent_name || ''),
            transaction_count: Number(row.transaction_count || 0),
            total_amount: Number(row.total_amount || 0),
            row_ids: '[]',
        },
    }));
}

async function aggregateNetwork(
    options: NativeAggregateOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Promise<StoredAggregateRow[]> {
    const source = textExpression(['account_name', 'card_number', 'account'], availableFields);
    const target = textExpression(['opponent_name', 'opponent_account', 'opponent_card_number'], availableFields);
    const amount = amountExpression(availableFields);
    const direction = directionExpression(availableFields);
    const rows = await createScopedQuery(options, availableFields, hasProfileLinks, params)
        .select(options.caseKnex.raw(`${source} AS source`))
        .select(options.caseKnex.raw(`${target} AS target`))
        .count<{ count: number | string }>({ count: 'id' })
        .select(options.caseKnex.raw(`ROUND(SUM(CASE WHEN ${direction} = 'in' THEN ${amount} ELSE 0 END), 2) AS in_amount`))
        .select(options.caseKnex.raw(`ROUND(SUM(CASE WHEN ${direction} = 'out' THEN ${amount} ELSE 0 END), 2) AS out_amount`))
        .andWhereRaw(`${source} <> ''`)
        .andWhereRaw(`${target} <> ''`)
        .groupByRaw(`${source}, ${target}`)
        .havingRaw('COUNT(*) >= ?', [Math.max(1, Number(params.minCount || 1))])
        .orderByRaw('COUNT(*) DESC')
        .limit(options.packageDefinition.manifest.budget.maxResultRows + 1) as unknown as Array<Record<string, unknown>>;
    return rows.map((row, index) => {
        const inAmount = Number(row.in_amount || 0);
        const outAmount = Number(row.out_amount || 0);
        return {
            position: index + 1,
            row: {
                index: index + 1,
                source: String(row.source || ''),
                target: String(row.target || ''),
                count: Number(row.count || 0),
                in_amount: inAmount,
                out_amount: outAmount,
                total_amount: Number((inAmount + outAmount).toFixed(2)),
                row_ids: '[]',
            },
        };
    });
}

/** 本地时间 `YYYY-MM-DD HH:mm:ss` 解析为毫秒；只用于求时间差 */
function parseWallClockMs(value: unknown): number {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(value ?? '').trim());
    if (!match) return Number.NaN;
    return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]),
        Number(match[4] || 0), Number(match[5] || 0), Number(match[6] || 0));
}

const SAME_COUNTER_ROW_ID_LIMIT = 200;

/**
 * 同柜台交易（审查报告 M-7）：同一柜员/终端（加银行、网点区分同号柜员）的流水按时间排序，
 * 相邻两笔间隔不超过 windowMinutes 就归入同一簇，跨零点也能连上。原来按自然日分组，windowMinutes 没有生效。
 * 每一簇带上流水 id，钻取与汇总一致。逐行流式读取，内存里只保留当前一簇。
 */
async function aggregateSameCounter(
    options: NativeAggregateOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Promise<StoredAggregateRow[]> {
    const counter = textExpression(['teller_code', 'terminal_number', 'trading_outlet'], availableFields);
    const outlet = textExpression(['trading_outlet', 'branch_name'], availableFields);
    // 分组键补充银行/网点上下文：不同银行/网点的相同柜员号（如"001"）不应并入同一组（审查报告 L-6）
    const counterContext = textExpression(['bank_name', 'trading_outlet', 'branch_name'], availableFields);
    const participant = textExpression(['account_name', 'card_number', 'account'], availableFields);
    if (counter === "''" || !availableFields.has('transaction_time')) return [];
    const windowMs = Math.max(1, Number(params.windowMinutes || 30)) * 60_000;
    const minCount = Math.max(2, Number(params.minCount || 2));
    const minPeople = Math.max(1, Number(params.minPeople || 2));
    const maxRows = options.packageDefinition.manifest.budget.maxResultRows;
    const amount = amountExpression(availableFields);

    const stream = createScopedQuery(options, availableFields, hasProfileLinks, params)
        .select('id', 'transaction_time')
        .select(options.caseKnex.raw(`${counter} AS counter_code`))
        .select(options.caseKnex.raw(`${counterContext} AS counter_context`))
        .select(options.caseKnex.raw(`${outlet} AS outlet_name`))
        .select(options.caseKnex.raw(`${participant} AS participant`))
        .select(options.caseKnex.raw(`${amount} AS amount_value`))
        .andWhereRaw(`${counter} <> ''`)
        .andWhereRaw("TRIM(COALESCE(??, '')) <> ''", ['transaction_time'])
        .orderByRaw(`${counter} ASC, ${counterContext} ASC, ?? ASC, id ASC`, ['transaction_time'])
        .stream();

    const output: StoredAggregateRow[] = [];
    type Item = { id: number | string; at: number; time: string; participant: string; amount: number };
    let cluster: Item[] = [];
    let clusterKey = '';
    let clusterCounter = '';
    let clusterOutlet = '';
    const flush = () => {
        if (cluster.length >= minCount && output.length <= maxRows) {
            const people = Array.from(new Set(cluster.map(item => item.participant).filter(Boolean)));
            if (people.length >= minPeople) {
                const amounts = cluster.map(item => item.amount);
                output.push({
                    position: output.length + 1,
                    row: {
                        index: output.length + 1,
                        counter_code: clusterCounter,
                        outlet_name: clusterOutlet,
                        time_range: `${cluster[0].time} - ${cluster[cluster.length - 1].time}`,
                        participants: people.join('、'),
                        people_count: people.length,
                        transaction_count: cluster.length,
                        total_amount: Number(amounts.reduce((sum, value) => sum + value, 0).toFixed(2)),
                        max_amount: Number(Math.max(...amounts).toFixed(2)),
                        row_ids: JSON.stringify(cluster.slice(0, SAME_COUNTER_ROW_ID_LIMIT).map(item => item.id)),
                        transaction_day: cluster[0].time.slice(0, 10),
                    },
                });
            }
        }
        cluster = [];
    };
    for await (const raw of stream as AsyncIterable<Record<string, unknown>>) {
        const key = `${String(raw.counter_code ?? '')}\u0000${String(raw.counter_context ?? '')}`;
        const time = String(raw.transaction_time ?? '').trim();
        const at = parseWallClockMs(time);
        if (!Number.isFinite(at)) continue;
        const previous = cluster[cluster.length - 1];
        if (key !== clusterKey || (previous && at - previous.at > windowMs)) {
            flush();
            if (output.length > maxRows) {
                (stream as any).destroy?.();
                break;
            }
            clusterKey = key;
            clusterCounter = String(raw.counter_code ?? '');
            clusterOutlet = String(raw.outlet_name ?? '');
        }
        cluster.push({
            id: raw.id as number | string,
            at,
            time,
            participant: String(raw.participant ?? '').trim(),
            amount: Number(raw.amount_value) || 0,
        });
    }
    flush();
    // 按簇的开始时间排序，保持与原来按时间先后展示一致
    output.sort((left, right) => String(left.row.time_range).localeCompare(String(right.row.time_range)));
    output.forEach((item, index) => {
        item.position = index + 1;
        item.row.index = index + 1;
    });
    return output;
}

function aggregateRows(
    options: NativeAggregateOptions,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    params: Record<string, unknown>,
): Promise<StoredAggregateRow[]> {
    if (options.pluginId === 'pending_statement') return aggregatePending(options, availableFields, hasProfileLinks, params);
    if (options.pluginId === 'fund_transaction_network') return aggregateNetwork(options, availableFields, hasProfileLinks, params);
    return aggregateSameCounter(options, availableFields, hasProfileLinks, params);
}

function applyDrilldownPredicate(
    query: Knex.QueryBuilder,
    pluginId: NativeAggregatePluginId,
    row: Record<string, unknown>,
    availableFields: Set<string>,
): void {
    if (pluginId === 'pending_statement') {
        const account = textExpression(['opponent_account', 'opponent_card_number'], availableFields);
        const name = textExpression(['opponent_name'], availableFields);
        const key = `COALESCE(NULLIF(${account}, ''), ${name})`;
        query.andWhereRaw(`${key} = ?`, [String(row.opponent_account || row.opponent_name || '')]);
        return;
    }
    if (pluginId === 'fund_transaction_network') {
        query.andWhereRaw(`${textExpression(['account_name', 'card_number', 'account'], availableFields)} = ?`, [String(row.source || '')]);
        query.andWhereRaw(`${textExpression(['opponent_name', 'opponent_account', 'opponent_card_number'], availableFields)} = ?`, [String(row.target || '')]);
        return;
    }
    query.andWhereRaw(`${textExpression(['teller_code', 'terminal_number', 'trading_outlet'], availableFields)} = ?`, [String(row.counter_code || '')]);
    if (availableFields.has('transaction_time')) {
        query.andWhereRaw('SUBSTR(??, 1, 10) = ?', ['transaction_time', String(row.transaction_day || '')]);
    }
}

export async function runSystemBankAggregateQuery(
    options: NativeAggregateOptions,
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

    options.onProgress?.({ percent: 10, message: '正在执行数据库聚合' });
    const sourceCountRow = await createScopedQuery(options, availableFields, hasProfileLinks, params)
        .count<{ count: number | string }>({ count: 'id' }).first();
    const sourceCount = Number(sourceCountRow?.count || 0);
    let rows: StoredAggregateRow[];
    try {
        rows = await aggregateRows(options, availableFields, hasProfileLinks, params);
        assertNotAborted(options.signal);
        const maxResultRows = options.packageDefinition.manifest.budget.maxResultRows;
        const truncated = rows.length > maxResultRows;
        if (truncated) rows.length = maxResultRows;
        const resultRows = rows.length;
        const createdAt = Date.now();
        for (let index = 0; index < rows.length; index += RESULT_FLUSH_SIZE) {
            const chunk = rows.slice(index, index + RESULT_FLUSH_SIZE).map(item => ({
                execution_id: options.executionId,
                position: item.position,
                row_json: JSON.stringify(item.row),
                created_at: createdAt,
            }));
            if (chunk.length) await options.caseKnex.batchInsert(RESULT_TABLE, chunk, RESULT_INSERT_BATCH_SIZE);
        }
        rows.length = 0;
        options.onProgress?.({ percent: 100, message: '数据库聚合完成' });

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
                const parsedRows = pageRows.map((item) => {
                    const row = JSON.parse(item.row_json) as Record<string, string | number | boolean | null>;
                    return {
                        ...row,
                        drilldown_dataset_id: drilldownDatasetId,
                        drilldown_cursor: encodeCursor({ row }),
                    };
                });
                const last = pageRows[pageRows.length - 1];
                return {
                    rows: parsedRows,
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
                // 结果行带了流水 id（同柜台按时间窗口聚类）时直接返回，保证钻取与汇总一致
                const embedded = (() => {
                    const value = (row as Record<string, unknown>).row_ids;
                    if (typeof value !== 'string' || !value || value === '[]') return [];
                    try {
                        const parsed = JSON.parse(value);
                        return Array.isArray(parsed) ? parsed.slice(0, DRILLDOWN_LIMIT) : [];
                    } catch {
                        return [];
                    }
                })();
                if (embedded.length) return { rows: embedded.map(rowId => ({ row_id: rowId })), nextCursor: null };
                const query = createScopedQuery(options, availableFields, hasProfileLinks, params).select('id');
                if (options.pluginId === 'pending_statement' && !applyPendingKeywordFilter(query, params, availableFields)) {
                    return { rows: [], nextCursor: null };
                }
                applyDrilldownPredicate(query, options.pluginId, row as Record<string, unknown>, availableFields);
                const ids = await query.orderBy('id', 'asc').limit(Math.min(limit, DRILLDOWN_LIMIT)) as Array<{ id: number | string }>;
                return { rows: ids.map(item => ({ row_id: item.id })), nextCursor: null };
            },
        };
        return {
            result: {
                summary: {
                    matchedCount: resultRows,
                    executionMode: 'native-sql-materialized',
                    truncated,
                },
                datasets: [{ datasetId, name: 'results', label: '分析结果' }],
            },
            usage: {
                queries: 3,
                rowsRead: sourceCount,
                resultRows,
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
