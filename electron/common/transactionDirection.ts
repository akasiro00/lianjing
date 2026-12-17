/**
 * @file transactionDirection.ts
 * @description 借贷方向判定的全项目唯一实现。
 *
 * 背景：曾有 5 套 JS 实现散落在各系统算法文件中且互相漂移（关键词表不一致、
 * 判定顺序不同、金额兜底是否去千分位不一致），导致同一条流水在不同分析里方向不同。
 *
 * 判定语义（顺序即优先级）：
 * 1. 整串精确匹配（最高精度）：借记/贷记、单字母 D/C/DR/CR 等标准标志；
 * 2. 高精度多字词子串（先于泛化单字）：如"转入"先于"支"命中，
 *    否则"支付宝转入"会被泛化的"支/付"误判为支出；
 * 3. 泛化单字子串：出/借/付/支/取/消费 vs 入/进/收/贷/存；
 *    冲正/撤销类描述（取消、冲正等）跳过 1-3，直接按金额判定；
 * 4. 金额兜底（千分位、尾随负号、括号负数安全）：负→out，正→in，零/不可解析→''（由调用方决定默认值）。
 */

export type TransactionDirection = 'in' | 'out' | ''

const EXACT_OUT = new Set([
    'd', 'dr', 'debit', 'out',
    '出', '支出', '借', '借记', '借方', '转出', '付出',
])
const EXACT_IN = new Set([
    'c', 'cr', 'credit', 'in',
    '入', '进', '收入', '贷', '贷记', '贷方', '转入', '存入',
])

// 多字词优先：两组都比对后再落到泛化单字，保证"支付宝转入"命中"转入"而非"付"
const SPECIFIC_OUT = ['支出', '转出', '付款', '出账', '借方', '借记', '取现', '支取', '提现', 'debit']
const SPECIFIC_IN = ['收入', '转入', '收款', '入账', '贷方', '贷记', '存入', '存现', 'credit']

const GENERIC_OUT = ['出', '借', '付', '支', '取', '消费']
const GENERIC_IN = ['入', '进', '收', '贷', '存']

// 冲正/撤销类描述本身不表示方向（"取消"含"取"、"冲销"可能是任一方向），不做关键词匹配，直接按金额符号判定
const AMBIGUOUS = ['取消', '撤销', '撤回', '冲正', '冲销', '冲账', '抹账']

/** 供 SQL 版本（electron/main/database/transactionDirectionSql.ts）复用，保证两边词表一致 */
export const TRANSACTION_DIRECTION_TOKENS = Object.freeze({
    exactOut: Array.from(EXACT_OUT),
    exactIn: Array.from(EXACT_IN),
    specificOut: SPECIFIC_OUT,
    specificIn: SPECIFIC_IN,
    genericOut: GENERIC_OUT,
    genericIn: GENERIC_IN,
    ambiguous: AMBIGUOUS,
})

function normalizeFlag(value: unknown): string {
    return String(value ?? '').trim().toLowerCase()
}

/**
 * 金额符号解析；不可解析返回 NaN。
 * 支持千分位、全角负号、尾随负号（"1,234.56-"，部分银行导出格式）和括号负数（"(1,234.56)"）
 */
export function parseSignedAmount(value: unknown): number {
    if (typeof value === 'number') return Number.isFinite(value) ? value : Number.NaN
    let normalized = String(value ?? '')
        .replace(/[－−‐]/g, '-')
        .replace(/（/g, '(')
        .replace(/）/g, ')')
        .replace(/[,\s]/g, '')
        .replace(/^[¥￥$]/, '')
    if (!normalized) return Number.NaN
    let negative = false
    const parenthesized = /^\((.+)\)$/.exec(normalized)
    if (parenthesized) {
        negative = true
        normalized = parenthesized[1]
    } else if (/^[\d.]+-$/.test(normalized)) {
        negative = true
        normalized = normalized.slice(0, -1)
    }
    const parsed = Number(normalized)
    if (!Number.isFinite(parsed)) return Number.NaN
    return negative ? -Math.abs(parsed) : parsed
}

export function resolveTransactionDirection(flagValue: unknown, amountValue?: unknown): TransactionDirection {
    const flag = normalizeFlag(flagValue)
    if (flag && !AMBIGUOUS.some(token => flag.includes(token))) {
        if (EXACT_OUT.has(flag)) return 'out'
        if (EXACT_IN.has(flag)) return 'in'
        const specificOut = SPECIFIC_OUT.some(token => flag.includes(token))
        const specificIn = SPECIFIC_IN.some(token => flag.includes(token))
        if (specificOut && !specificIn) return 'out'
        if (specificIn && !specificOut) return 'in'
        if (!specificOut && !specificIn) {
            const genericOut = GENERIC_OUT.some(token => flag.includes(token))
            const genericIn = GENERIC_IN.some(token => flag.includes(token))
            if (genericOut && !genericIn) return 'out'
            if (genericIn && !genericOut) return 'in'
        }
        // 双向词并存（如"互转"类复合描述）→ 落到金额兜底
    }
    const amount = parseSignedAmount(amountValue)
    if (amount < 0) return 'out'
    if (amount > 0) return 'in'
    return ''
}

/** 需要二值结果的调用方使用：无法判定时取 fallback（各算法历史默认均为 'in'） */
export function transactionDirectionOrDefault(
    flagValue: unknown,
    amountValue: unknown,
    fallback: 'in' | 'out' = 'in',
): 'in' | 'out' {
    return resolveTransactionDirection(flagValue, amountValue) || fallback
}
