/**
 * @file transactionDirectionSql.ts
 * @description resolveTransactionDirection（electron/common/transactionDirection.ts）的 SQLite 版本。
 *
 * 库内金额统一存正数，收支方向由借贷标志表示。SQL 里过滤或汇总方向时必须用这里的表达式，
 * 不能只看 amount 的正负，也不能只比对少数几个标志值。
 * 判定顺序与 JS 版本一致：冲正类跳过关键词 → 整串精确匹配 → 多字词 → 泛化单字 → 金额符号。
 * 词表直接取自 JS 版本，测试 transactionDirectionSql.spec.ts 逐项对拍两边结果。
 */
import { TRANSACTION_DIRECTION_TOKENS } from '../../common/transactionDirection';

// 库里最常见的标准标志值（原样存储，不需要标准化就能判定）
const FAST_OUT_VALUES = ['出', '借', 'D', 'd', 'debit', 'DEBIT', 'Debit'];
const FAST_IN_VALUES = ['进', '贷', 'C', 'c', 'credit', 'CREDIT', 'Credit'];

function sqlLiteral(value: string): string {
    return `'${value.replace(/'/g, "''")}'`;
}

function containsAny(flagSql: string, tokens: readonly string[]): string {
    return `(${tokens.map(token => `instr(${flagSql}, ${sqlLiteral(token)}) > 0`).join(' OR ')})`;
}

/**
 * 生成返回 'in' / 'out' / '' 的 CASE 表达式。
 * @param flagSql 借贷标志列的 SQL 表达式（已转义的列名或 COALESCE(...)）；没有该列时传 NULL
 * @param amountSql 金额列的 SQL 表达式；没有该列时传 NULL
 * @param fallback 无法判定时的取值，默认 ''；需要二值结果时传 'in' 或 'out'
 */
export function transactionDirectionSql(
    flagSql: string,
    amountSql: string,
    fallback: '' | 'in' | 'out' = '',
): string {
    const t = TRANSACTION_DIRECTION_TOKENS;
    const flag = `LOWER(TRIM(COALESCE(CAST(${flagSql} AS TEXT), '')))`;
    const amount = `CAST(${amountSql} AS REAL)`;
    const keywordUsable = `(${flag} <> '' AND NOT ${containsAny(flag, t.ambiguous)})`;
    const exactOut = `${flag} IN (${t.exactOut.map(sqlLiteral).join(', ')})`;
    const exactIn = `${flag} IN (${t.exactIn.map(sqlLiteral).join(', ')})`;
    const specificOut = containsAny(flag, t.specificOut);
    const specificIn = containsAny(flag, t.specificIn);
    const genericOut = containsAny(flag, t.genericOut);
    const genericIn = containsAny(flag, t.genericIn);
    // 快速分支：入库时借贷标志已标准化为"进/出"，标准值直接按原值比较，不做 LOWER/TRIM 和逐词 instr。
    // SQLite 不复用子表达式，完整判定对每行要重复计算几十次标准化，大表上明显变慢。
    // 这些值都在精确匹配集合里且不含冲正类词，结果与完整判定一致（transactionDirectionSql.spec 对拍）。
    const rawFlag = `CAST(${flagSql} AS TEXT)`;
    const fastOut = FAST_OUT_VALUES.map(sqlLiteral).join(', ');
    const fastIn = FAST_IN_VALUES.map(sqlLiteral).join(', ');
    return `(CASE
        WHEN ${rawFlag} IN (${fastOut}) THEN 'out'
        WHEN ${rawFlag} IN (${fastIn}) THEN 'in'
        WHEN ${keywordUsable} AND ${exactOut} THEN 'out'
        WHEN ${keywordUsable} AND ${exactIn} THEN 'in'
        WHEN ${keywordUsable} AND ${specificOut} AND NOT ${specificIn} THEN 'out'
        WHEN ${keywordUsable} AND ${specificIn} AND NOT ${specificOut} THEN 'in'
        WHEN ${keywordUsable} AND NOT ${specificOut} AND NOT ${specificIn} AND ${genericOut} AND NOT ${genericIn} THEN 'out'
        WHEN ${keywordUsable} AND NOT ${specificOut} AND NOT ${specificIn} AND ${genericIn} AND NOT ${genericOut} THEN 'in'
        WHEN ${amount} < 0 THEN 'out'
        WHEN ${amount} > 0 THEN 'in'
        ELSE ${sqlLiteral(fallback)}
    END)`;
}

/** bank_transactions 标准列（debit_credit_flag、amount）的方向表达式 */
export function bankTransactionDirectionSql(
    columns: { hasDebitCreditFlag: boolean; hasAmount: boolean },
    fallback: '' | 'in' | 'out' = '',
): string {
    return transactionDirectionSql(
        columns.hasDebitCreditFlag ? '"debit_credit_flag"' : 'NULL',
        columns.hasAmount ? '"amount"' : 'NULL',
        fallback,
    );
}
