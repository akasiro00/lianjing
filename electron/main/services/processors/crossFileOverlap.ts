/**
 * @file crossFileOverlap.ts
 * @description 银行流水跨文件重叠判定（审查报告 M-1）。
 *
 * 同一张卡的两份流水时段重叠时，重叠部分会被导入两次。按能否可靠识别分三档：
 * 1. 有交易流水号：卡号 + 流水号 + 子流水号相同，导入时自动去重；
 * 2. 没有流水号但有余额：卡号 + 时间（秒）+ 金额 + 方向 + 余额都相同，列为"疑似跨文件重复"，交给用户确认，不自动删；
 *    同卡同秒同金额的两笔真实交易余额一定不同，所以有余额时才能区分重复导入和真实交易；
 * 3. 流水号和余额都没有：无法区分，不判重，只提示笔数。
 * 只比较不同文件（source_file_hash 不同或为空）的记录：同一文件内的同值记录由 row_hash 处理。
 */
import type { Knex } from 'knex';

const TABLE = 'bank_transactions';
const CHUNK = 400;
const MAX_REPORTED_ROW_IDS = 2_000;

export interface CrossFileOverlapReport {
    suspectedGroups: number;
    suspectedRowIds: Array<number | string>;
    unverifiableCount: number;
}

const text = (value: unknown) => String(value ?? '').trim();
const cardOf = (row: Record<string, unknown>) => text(row.card_number) || text(row.account);

async function columnsOf(knex: Knex | Knex.Transaction): Promise<Set<string>> {
    return new Set(Object.keys(await knex(TABLE).columnInfo()));
}

/**
 * 第 1 档：去掉"其他文件里已有相同卡号 + 流水号 + 子流水号"的行，返回被去掉的行。
 * fileHash 为空（非文件导入）时不处理，避免把同一次导入的前几批当成"其他文件"。
 */
export async function dropCrossFileSerialDuplicates(
    trx: Knex.Transaction,
    tableName: string,
    rows: any[],
    fileHash: string | undefined,
): Promise<any[]> {
    if (tableName !== TABLE || !fileHash || rows.length === 0) return [];
    const columns = await columnsOf(trx);
    if (!columns.has('serial_number') || !columns.has('source_file_hash')) return [];
    const hasSub = columns.has('sub_serial_number');
    const candidates = rows.filter(row => text(row.serial_number) && cardOf(row));
    if (candidates.length === 0) return [];

    const keyOf = (row: Record<string, unknown>) => `${cardOf(row)}|${text(row.serial_number)}|${hasSub ? text(row.sub_serial_number) : ''}`;
    const existing = new Set<string>();
    const serials = Array.from(new Set(candidates.map(row => text(row.serial_number))));
    const selectColumns = ['serial_number', ...(hasSub ? ['sub_serial_number'] : []),
        ...['card_number', 'account'].filter(column => columns.has(column))];
    for (let index = 0; index < serials.length; index += CHUNK) {
        const found = await trx(TABLE)
            .select(selectColumns)
            .whereIn('serial_number', serials.slice(index, index + CHUNK))
            .andWhere(builder => builder.whereNull('source_file_hash').orWhereNot('source_file_hash', fileHash)) as unknown as Array<Record<string, unknown>>;
        found.forEach(row => existing.add(keyOf(row)));
    }
    if (existing.size === 0) return [];
    return candidates.filter(row => existing.has(keyOf(row)));
}

/** 第 2、3 档：本次导入完成后，在同一事务里统计疑似跨文件重复和无法判重的笔数 */
export async function reviewCrossFileOverlap(
    trx: Knex.Transaction,
    tableName: string,
    fileHash: string | undefined,
): Promise<CrossFileOverlapReport | null> {
    if (tableName !== TABLE || !fileHash) return null;
    const columns = await columnsOf(trx);
    for (const column of ['source_file_hash', 'transaction_time', 'amount']) {
        if (!columns.has(column)) return null;
    }
    const hasSerial = columns.has('serial_number');
    const hasBalance = columns.has('balance');
    const card = (alias: string) => {
        const parts = ['card_number', 'account'].filter(column => columns.has(column));
        if (parts.length === 2) return `COALESCE(NULLIF(TRIM(${alias}.card_number), ''), TRIM(${alias}.account))`;
        return parts.length ? `TRIM(${alias}.${parts[0]})` : "''";
    };
    const noSerial = (alias: string) => (hasSerial ? `TRIM(COALESCE(${alias}.serial_number, '')) = ''` : '1 = 1');
    const hasBalanceValue = (alias: string) => (hasBalance
        ? `${alias}.balance IS NOT NULL AND TRIM(CAST(${alias}.balance AS TEXT)) <> ''`
        : '1 = 0');
    const flagEqual = columns.has('debit_credit_flag')
        ? "COALESCE(o.debit_credit_flag, '') = COALESCE(n.debit_credit_flag, '')"
        : '1 = 1';

    let suspectedGroups = 0;
    const suspectedRowIds: Array<number | string> = [];
    if (hasBalance) {
        const pairs = await trx.raw(`
            SELECT n.id AS new_id, o.id AS old_id
            FROM ${TABLE} n
            JOIN ${TABLE} o
              ON o.transaction_time = n.transaction_time
             AND o.id <> n.id
             AND (o.source_file_hash IS NULL OR o.source_file_hash <> n.source_file_hash)
             AND ${card('o')} = ${card('n')}
             AND CAST(o.amount AS REAL) = CAST(n.amount AS REAL)
             AND CAST(o.balance AS REAL) = CAST(n.balance AS REAL)
             AND ${flagEqual}
            WHERE n.source_file_hash = ?
              AND ${noSerial('n')}
              AND ${hasBalanceValue('n')}
              AND ${card('n')} <> ''
            ORDER BY n.id
            LIMIT ?
        `, [fileHash, MAX_REPORTED_ROW_IDS]) as Array<{ new_id: number; old_id: number }>;
        const groups = new Map<number, Set<number>>();
        for (const pair of pairs) {
            if (!groups.has(pair.new_id)) groups.set(pair.new_id, new Set());
            groups.get(pair.new_id)!.add(pair.old_id);
        }
        suspectedGroups = groups.size;
        const ids = new Set<number | string>();
        groups.forEach((olds, newId) => {
            ids.add(newId);
            olds.forEach(id => ids.add(id));
        });
        suspectedRowIds.push(...Array.from(ids).slice(0, MAX_REPORTED_ROW_IDS));
    }

    const [{ n: unverifiable }] = await trx.raw(`
        SELECT COUNT(*) AS n FROM ${TABLE}
        WHERE source_file_hash = ?
          AND ${hasSerial ? "TRIM(COALESCE(serial_number, '')) = ''" : '1 = 1'}
          AND ${hasBalance ? "(balance IS NULL OR TRIM(CAST(balance AS TEXT)) = '')" : '1 = 1'}
    `, [fileHash]) as Array<{ n: number }>;

    return { suspectedGroups, suspectedRowIds, unverifiableCount: Number(unverifiable) || 0 };
}

export function describeCrossFileOverlap(report: CrossFileOverlapReport | null | undefined): string[] {
    if (!report) return [];
    const notices: string[] = [];
    if (report.suspectedGroups > 0) {
        notices.push(`发现 ${report.suspectedGroups} 笔疑似与已导入文件重复的流水（卡号、时间、金额、方向、余额都相同），未自动删除，请在导入结果中核对`);
    }
    if (report.unverifiableCount > 0) {
        notices.push(`${report.unverifiableCount} 笔流水既无交易流水号也无余额，无法与其他文件判重；同一张卡的多份流水时段重叠时请人工核对`);
    }
    return notices;
}
