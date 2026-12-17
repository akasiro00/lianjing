import type { Knex } from 'knex';
import { bankTransactionDirectionSql } from '../../database/transactionDirectionSql';

export const MONEY_FLOW_TABLE = 'bank_transactions';

const SOURCE_IDENTITY_FIELDS = ['card_number', 'account', 'account_number', 'card_no'];
const OPPONENT_IDENTITY_FIELDS = ['opponent_card_number', 'opponent_account', 'opponent_name'];
const OPPONENT_LABEL_FIELDS = ['opponent_name', 'opponent_account', 'opponent_card_number'];

export interface MoneyFlowColumnContext {
    tableName: string;
    columns: Set<string>;
    sourceIdentityFields: string[];
    opponentIdentityFields: string[];
    opponentLabelFields: string[];
    hasAmount: boolean;
    hasDebitCreditFlag: boolean;
    hasTransactionTime: boolean;
}

const contextCache = new WeakMap<Knex, Map<string, MoneyFlowColumnContext>>();

function isSafeIdentifier(identifier: string): boolean {
    return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(identifier);
}

export function quoteIdentifier(identifier: string): string {
    if (!isSafeIdentifier(identifier)) {
        throw new Error(`Invalid SQL identifier: ${identifier}`);
    }
    return `"${identifier}"`;
}

function normalizeColumnInfo(columnInfo: Record<string, any>): Set<string> {
    return new Set(Object.keys(columnInfo || {}));
}

export async function getMoneyFlowColumnContext(
    knex: Knex,
    tableName: string = MONEY_FLOW_TABLE,
): Promise<MoneyFlowColumnContext> {
    let tableCache = contextCache.get(knex);
    if (!tableCache) {
        tableCache = new Map<string, MoneyFlowColumnContext>();
        contextCache.set(knex, tableCache);
    }

    const cached = tableCache.get(tableName);
    if (cached) {
        return cached;
    }

    const columns = normalizeColumnInfo(await knex(tableName).columnInfo());
    const context: MoneyFlowColumnContext = {
        tableName,
        columns,
        sourceIdentityFields: SOURCE_IDENTITY_FIELDS.filter(field => columns.has(field)),
        opponentIdentityFields: OPPONENT_IDENTITY_FIELDS.filter(field => columns.has(field)),
        opponentLabelFields: OPPONENT_LABEL_FIELDS.filter(field => columns.has(field)),
        hasAmount: columns.has('amount'),
        hasDebitCreditFlag: columns.has('debit_credit_flag'),
        hasTransactionTime: columns.has('transaction_time'),
    };

    tableCache.set(tableName, context);
    return context;
}

export function buildCoalesceSql(fields: string[], fallbackSql: string): string {
    if (fields.length === 0) {
        return fallbackSql;
    }

    const parts = fields.map(field => `NULLIF(${quoteIdentifier(field)}, '')`);
    return `COALESCE(${[...parts, fallbackSql].join(', ')})`;
}

export function buildOpponentIdentitySql(context: MoneyFlowColumnContext): string {
    return buildCoalesceSql(context.opponentIdentityFields, `'unknown:' || ${quoteIdentifier('id')}`);
}

export function buildOpponentLabelAggregateSql(context: MoneyFlowColumnContext): string {
    if (context.opponentLabelFields.length === 0) {
        return "''";
    }

    const parts = context.opponentLabelFields.map(field => `MAX(NULLIF(${quoteIdentifier(field)}, ''))`);
    return `COALESCE(${[...parts, "''"].join(', ')})`;
}

export function applyAnyFieldIn(
    query: Knex.QueryBuilder,
    fields: string[],
    values: string[],
): void {
    const filteredValues = values.map(value => String(value || '').trim()).filter(Boolean);
    if (fields.length === 0 || filteredValues.length === 0) {
        query.whereRaw('1 = 0');
        return;
    }

    query.where(function (this: Knex.QueryBuilder) {
        fields.forEach((field, index) => {
            const method = index === 0 ? 'whereIn' : 'orWhereIn';
            (this as any)[method](field, filteredValues);
        });
    });
}

export function applySourceIdentityFilter(
    query: Knex.QueryBuilder,
    context: MoneyFlowColumnContext,
    values: string[],
): void {
    applyAnyFieldIn(query, context.sourceIdentityFields, values);
}

export function applyOpponentIdentityFilter(
    query: Knex.QueryBuilder,
    context: MoneyFlowColumnContext,
    values: string[],
): void {
    applyAnyFieldIn(query, context.opponentIdentityFields, values);
}

export function applyDirectionFilter(
    query: Knex.QueryBuilder,
    context: MoneyFlowColumnContext,
    direction: 'in' | 'out',
): void {
    if (!context.hasAmount && !context.hasDebitCreditFlag) {
        query.whereRaw('1 = 0');
        return;
    }
    // 库内金额统一存正数，方向由借贷标志表示；与 electron/common/transactionDirection.ts 同一口径
    query.whereRaw(`${bankTransactionDirectionSql(context)} = ?`, [direction]);
}

export function filterExistingMoneyFlowFields(
    context: MoneyFlowColumnContext,
    fields: string[],
): string[] {
    return fields.filter(field => context.columns.has(field));
}
