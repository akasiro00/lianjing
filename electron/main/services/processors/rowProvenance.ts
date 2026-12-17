/**
 * @file rowProvenance.ts
 * @description 银行流水的来源记录（审查报告 M-9）：每条流水能追溯到导入批次、源文件工作表和行号，并保留借贷标志、金额的原文。
 *
 * 这些值不放进映射后的行对象本身，而是登记在 WeakMap 里，直到 BatchIngestor 计算完 row_hash 后才写入行。
 * 这样来源列不参与去重哈希：同一笔交易从不同文件导入时哈希仍然相同。
 */
import { AsyncLocalStorage } from 'async_hooks';
import type { Knex } from 'knex';

export const PROVENANCE_TABLE = 'bank_transactions';

/** 列名 → 说明。只用 ALTER TABLE ADD COLUMN 增加，存量数据保持为空 */
export const PROVENANCE_COLUMNS = {
    source_file_hash: '导入批次（源文件 SHA-256，对应 import_logs.file_hash）',
    source_sheet: '源工作表',
    source_row: '源文件行号',
    raw_debit_credit_flag: '借贷标志原文',
    raw_amount: '金额原文',
} as const;

export type ProvenanceColumn = keyof typeof PROVENANCE_COLUMNS;

interface ImportContext {
    fileHash?: string;
}

interface RowSource {
    sheet?: string;
    row?: number | string;
    rawDebitCreditFlag?: string;
    rawAmount?: string;
}

const importContext = new AsyncLocalStorage<ImportContext>();
const rowSources = new WeakMap<object, RowSource>();

/** DataImporter 在解析文件时包一层，批次标识随调用链传到 BatchIngestor，不用改各解析器的函数签名 */
export function runWithImportContext<T>(context: ImportContext, fn: () => Promise<T>): Promise<T> {
    return importContext.run(context, fn);
}

/** 当前导入批次（源文件哈希）；非文件导入时为 undefined */
export function currentImportFileHash(): string | undefined {
    return importContext.getStore()?.fileHash;
}

function sourceOf(row: object): RowSource {
    let source = rowSources.get(row);
    if (!source) {
        source = {};
        rowSources.set(row, source);
    }
    return source;
}

export function recordRowLocation(row: unknown, sheet: string | undefined, rowNumber: number | string): void {
    if (!row || typeof row !== 'object') return;
    const source = sourceOf(row);
    source.sheet = sheet || undefined;
    source.row = rowNumber;
}

export function recordRawValues(row: unknown, raw: { debitCreditFlag?: unknown; amount?: unknown }): void {
    if (!row || typeof row !== 'object') return;
    const source = sourceOf(row);
    const text = (value: unknown) => (value === undefined || value === null || String(value).trim() === ''
        ? undefined
        : String(value).trim().slice(0, 200));
    source.rawDebitCreditFlag = text(raw.debitCreditFlag);
    source.rawAmount = text(raw.amount);
}

/** 与原 BatchIngestor 行标记格式一致："工作表:行号"，没有工作表时只有行号 */
export function sourceRowMarkerOf(row: object): string | undefined {
    const source = rowSources.get(row);
    if (!source || source.row === undefined) return undefined;
    return source.sheet ? `${source.sheet}:${source.row}` : String(source.row);
}

const columnCache = new WeakMap<object, Map<string, Promise<Set<string>>>>();

async function existingProvenanceColumns(trx: Knex | Knex.Transaction, tableName: string): Promise<Set<string>> {
    // 按底层 client 缓存：保存点事务是新对象，但表结构相同
    const cacheKey = ((trx as any).client || trx) as object;
    let byTable = columnCache.get(cacheKey);
    if (!byTable) {
        byTable = new Map();
        columnCache.set(cacheKey, byTable);
    }
    let pending = byTable.get(tableName);
    if (!pending) {
        pending = trx(tableName).columnInfo().then(info => new Set(
            Object.keys(info).filter(column => column in PROVENANCE_COLUMNS),
        ));
        byTable.set(tableName, pending);
    }
    return pending;
}

/** 在 row_hash 算完之后调用：把来源写进行对象，只写表里已有的列 */
export async function attachProvenance(trx: Knex | Knex.Transaction, tableName: string, rows: any[]): Promise<void> {
    if (tableName !== PROVENANCE_TABLE || rows.length === 0) return;
    const columns = await existingProvenanceColumns(trx, tableName);
    if (columns.size === 0) return;
    const fileHash = importContext.getStore()?.fileHash;
    for (const row of rows) {
        if (!row || typeof row !== 'object') continue;
        const source = rowSources.get(row) || {};
        const values: Record<ProvenanceColumn, unknown> = {
            source_file_hash: fileHash ?? null,
            source_sheet: source.sheet ?? null,
            source_row: source.row === undefined ? null : Number(source.row) || null,
            raw_debit_credit_flag: source.rawDebitCreditFlag ?? null,
            raw_amount: source.rawAmount ?? null,
        };
        // batchInsert 要求一批里每行的列一致，所以有该列就一律写（值可以是 null）
        for (const column of columns) row[column] = values[column as ProvenanceColumn];
    }
}

/** import_logs 的 file_hash → file_name；hashes 不传时取全部（导出用，导入日志条数很少） */
export async function loadImportFileNames(knex: Knex, hashes?: string[]): Promise<Map<string, string>> {
    const fileNames = new Map<string, string>();
    if (hashes && hashes.length === 0) return fileNames;
    if (!(await knex.schema.hasTable('import_logs'))) return fileNames;
    const query = knex('import_logs').select('file_hash', 'file_name');
    if (hashes) query.whereIn('file_hash', hashes);
    (await query as Array<{ file_hash: string; file_name: string }>)
        .forEach(log => fileNames.set(log.file_hash, log.file_name));
    return fileNames;
}

/** 可读的来源描述："文件名 / 工作表 / 第 N 行"；升级前导入的数据没有来源 */
export function formatSourceLocation(row: Record<string, any>, fileNames: Map<string, string>): string {
    if (!row.source_file_hash && !row.source_sheet && (row.source_row === null || row.source_row === undefined)) {
        return '导入早于本版本，无源位置';
    }
    return [
        fileNames.get(row.source_file_hash) || (row.source_file_hash ? `批次 ${String(row.source_file_hash).slice(0, 8)}` : ''),
        row.source_sheet || '',
        row.source_row ? `第 ${row.source_row} 行` : '',
    ].filter(Boolean).join(' / ');
}

/**
 * 给查询结果补一个可读的来源描述 source_location。文件名按本页涉及的批次到 import_logs 查一次。
 */
export async function decorateSourceLocation(knex: Knex, tableName: string, rows: any[]): Promise<void> {
    if (tableName !== PROVENANCE_TABLE || rows.length === 0) return;
    const hashes = Array.from(new Set(rows.map(row => row?.source_file_hash).filter(Boolean))) as string[];
    const fileNames = await loadImportFileNames(knex, hashes);
    for (const row of rows) {
        if (row && typeof row === 'object') row.source_location = formatSourceLocation(row, fileNames);
    }
}

/** 建表/打开案件库时补齐来源列 */
export async function ensureProvenanceColumns(knex: Knex): Promise<void> {
    if (!(await knex.schema.hasTable(PROVENANCE_TABLE))) return;
    const info = await knex(PROVENANCE_TABLE).columnInfo() as Record<string, unknown>;
    const missing = (Object.keys(PROVENANCE_COLUMNS) as ProvenanceColumn[]).filter(column => !info[column]);
    if (missing.length === 0) return;
    await knex.schema.alterTable(PROVENANCE_TABLE, (table) => {
        for (const column of missing) {
            if (column === 'source_row') table.integer(column);
            else table.text(column);
        }
    });
    columnCache.delete(((knex as any).client || knex) as object);
}
