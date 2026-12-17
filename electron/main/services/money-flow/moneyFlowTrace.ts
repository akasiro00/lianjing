import type { Knex } from 'knex';
import { getCaseDatabaseInfo } from '../../database/knex';
import { bankTransactionDirectionSql } from '../../database/transactionDirectionSql';
import { MoneyFlowTimelinePoint } from './moneyFlowTypes';

// 库内金额统一存正数，方向由借贷标志表示；与 electron/common/transactionDirection.ts 同一口径
const DIRECTION_SQL = bankTransactionDirectionSql({ hasDebitCreditFlag: true, hasAmount: true });

/** 库内交易时间是本地时间 `YYYY-MM-DD HH:mm:ss`，按本地时间解析 */
function parseLocalDateTime(value: unknown): number {
    const text = String(value ?? '').trim();
    const parsed = new Date(text.includes('T') ? text : text.replace(/-/g, '/')).getTime();
    if (!Number.isFinite(parsed)) {
        throw new Error(`无法解析交易时间: ${text || '(空)'}`);
    }
    return parsed;
}

/** 生成与库内格式一致的本地时间字符串，保证与 transaction_time 做字符串比较时语义正确 */
function formatLocalDateTime(ms: number): string {
    const date = new Date(ms);
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} `
        + `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function applyAccountSubject(builder: Knex.QueryBuilder, account: string): void {
    builder.where('card_number', account).orWhere('account_name', account);
}

function applyCardOrAccountSubject(builder: Knex.QueryBuilder, targetCard: string): void {
    builder.where('card_number', targetCard).orWhere('account', targetCard);
}

export async function getMoneyFlowNodeTimeline(
    caseId: number,
    account: string,
): Promise<MoneyFlowTimelinePoint[]> {
    const { knex } = await getCaseDatabaseInfo(caseId);

    const rows = await knex('bank_transactions')
        .select(
            knex.raw("strftime('%Y-%m-%d', transaction_time) as date"),
            knex.raw(`SUM(CASE WHEN ${DIRECTION_SQL} = 'in' THEN ABS(amount) ELSE 0 END) as amountIn`),
            knex.raw(`SUM(CASE WHEN ${DIRECTION_SQL} = 'out' THEN ABS(amount) ELSE 0 END) as amountOut`),
            knex.raw(`COUNT(CASE WHEN ${DIRECTION_SQL} = 'in' THEN 1 END) as countIn`),
            knex.raw(`COUNT(CASE WHEN ${DIRECTION_SQL} = 'out' THEN 1 END) as countOut`),
        )
        .where((builder: Knex.QueryBuilder) => applyAccountSubject(builder, account))
        .groupByRaw("strftime('%Y-%m-%d', transaction_time)")
        .orderBy('date', 'asc');

    return rows.map((row: any) => ({
        date: row.date,
        amountIn: Number(row.amountIn) || 0,
        amountOut: Number(row.amountOut) || 0,
        countIn: Number(row.countIn) || 0,
        countOut: Number(row.countOut) || 0,
    }));
}

export async function traceMoneyFlowSource(
    caseId: number,
    transaction: any,
    options: { timeWindowHours?: number } = {},
): Promise<any[]> {
    const { knex } = await getCaseDatabaseInfo(caseId);
    const window = (options.timeWindowHours || 48) * 3600 * 1000;
    const txTime = parseLocalDateTime(transaction.transaction_time);
    const startTime = formatLocalDateTime(txTime - window);
    const endTime = formatLocalDateTime(txTime);
    const targetCard = transaction.card_number || transaction.account;

    return knex('bank_transactions')
        .where((builder: Knex.QueryBuilder) => applyCardOrAccountSubject(builder, targetCard))
        .andWhereRaw(`${DIRECTION_SQL} = 'in'`)
        .andWhere('transaction_time', '>=', startTime)
        .andWhere('transaction_time', '<', endTime)
        .orderBy('transaction_time', 'desc')
        .limit(100);
}

export async function traceMoneyFlowTarget(
    caseId: number,
    transaction: any,
    options: { timeWindowHours?: number } = {},
): Promise<any[]> {
    const { knex } = await getCaseDatabaseInfo(caseId);
    const window = (options.timeWindowHours || 48) * 3600 * 1000;
    const txTime = parseLocalDateTime(transaction.transaction_time);
    const startTime = formatLocalDateTime(txTime);
    const endTime = formatLocalDateTime(txTime + window);
    const targetCard = transaction.card_number || transaction.account;

    return knex('bank_transactions')
        .where((builder: Knex.QueryBuilder) => applyCardOrAccountSubject(builder, targetCard))
        .andWhereRaw(`${DIRECTION_SQL} = 'out'`)
        .andWhere('transaction_time', '>', startTime)
        .andWhere('transaction_time', '<=', endTime)
        .orderBy('transaction_time', 'asc')
        .limit(100);
}

export async function traceMoneyFlowReverse(
    caseId: number,
    transaction: any,
    radius: number | null = null,
): Promise<any[]> {
    const { knex } = await getCaseDatabaseInfo(caseId);
    const oppCard = transaction.opponent_card_number;
    const oppAccount = transaction.opponent_account;
    const oppName = transaction.opponent_name;

    if (!oppCard && !oppAccount && !oppName) {
        return [];
    }

    const txTime = transaction.transaction_time;
    const buildSubjectQuery = (qb: Knex.QueryBuilder) => {
        qb.where(function (this: Knex.QueryBuilder) {
            if (oppCard) {
                this.orWhere('card_number', oppCard).orWhere('account', oppCard);
            }
            if (oppAccount) {
                this.orWhere('card_number', oppAccount).orWhere('account', oppAccount);
            }
            if (oppName) {
                this.orWhere('account_name', oppName);
            }
        });
    };

    if (radius !== null) {
        const prevRows = await knex('bank_transactions')
            .where(buildSubjectQuery)
            .andWhere('transaction_time', '<=', txTime)
            .orderBy('transaction_time', 'desc')
            .limit(radius + 1);

        const nextRows = await knex('bank_transactions')
            .where(buildSubjectQuery)
            .andWhere('transaction_time', '>', txTime)
            .orderBy('transaction_time', 'asc')
            .limit(radius);

        return [...prevRows.reverse(), ...nextRows].sort(
            (a, b) => new Date(a.transaction_time).getTime() - new Date(b.transaction_time).getTime(),
        );
    }

    return knex('bank_transactions')
        .where(buildSubjectQuery)
        .orderBy('transaction_time', 'asc');
}
