/**
 * @file MoneyFlowQueryBuilder.ts
 * @description Column-aware query builder for money flow analysis.
 */

import { Knex } from 'knex';
import {
    MONEY_FLOW_TABLE,
    MoneyFlowColumnContext,
    applyDirectionFilter,
    applySourceIdentityFilter,
    buildOpponentIdentitySql,
    buildOpponentLabelAggregateSql,
    getMoneyFlowColumnContext,
} from '../money-flow/moneyFlowColumns';

export interface IFlowRow {
    target_node?: string;
    source_node?: string;
    opponent_name: string;
    total: number;
    cnt: number;
}

export class MoneyFlowQueryBuilder {
    constructor(private knex: Knex) { }

    async getColumnContext(): Promise<MoneyFlowColumnContext> {
        return getMoneyFlowColumnContext(this.knex);
    }

    applyFilters(
        query: Knex.QueryBuilder,
        filters?: {
            amount?: { op: string, value: number },
            opponent?: { mode: 'include' | 'exclude', keywords: string[] }
        },
        columnContext?: MoneyFlowColumnContext,
    ): void {
        if (filters?.amount && filters.amount.value !== undefined) {
            const { op, value } = filters.amount;
            if (['>', '>=', '<', '<=', '='].includes(op)) {
                query.andWhereRaw('ABS(amount) ' + op + ' ?', [value]);
            }
        }

        const keywords = filters?.opponent?.keywords?.filter(Boolean) || [];
        if (!filters?.opponent || keywords.length === 0) {
            return;
        }

        const opponentFields = columnContext
            ? columnContext.opponentLabelFields
            : ['opponent_name', 'opponent_account'];
        const { mode } = filters.opponent;

        if (mode === 'include') {
            if (opponentFields.length === 0) {
                query.andWhereRaw('1 = 0');
                return;
            }

            query.andWhere(function (this: Knex.QueryBuilder) {
                for (const keyword of keywords) {
                    for (const field of opponentFields) {
                        this.orWhere(field, 'like', `%${keyword}%`);
                    }
                }
            });
            return;
        }

        if (mode === 'exclude' && opponentFields.length > 0) {
            query.andWhereNot(function (this: Knex.QueryBuilder) {
                for (const keyword of keywords) {
                    for (const field of opponentFields) {
                        this.orWhere(field, 'like', `%${keyword}%`);
                    }
                }
            });
        }
    }

    async buildOutFlowQuery(target: string, filters?: any): Promise<IFlowRow[]> {
        const targets = [target];
        const columnContext = await this.getColumnContext();
        const opponentIdentitySql = buildOpponentIdentitySql(columnContext);
        const opponentLabelSql = buildOpponentLabelAggregateSql(columnContext);

        const query = this.knex(MONEY_FLOW_TABLE)
            .where(function (this: Knex.QueryBuilder) {
                applySourceIdentityFilter(this, columnContext, targets);
            });

        applyDirectionFilter(query, columnContext, 'out');
        this.applyFilters(query, filters, columnContext);

        // 库内金额为正数（历史数据可能带负号），按绝对值汇总、从大到小取前 1000 个对手
        const result = await query
            .groupByRaw(opponentIdentitySql)
            .select(this.knex.raw(`${opponentIdentitySql} as target_node`))
            .select(this.knex.raw(`${opponentLabelSql} as opponent_name`))
            .select(this.knex.raw('SUM(ABS(amount)) as total'))
            .count('id as cnt')
            .orderByRaw('SUM(ABS(amount)) desc')
            .limit(1000);

        return result as any as IFlowRow[];
    }

    async buildInFlowQuery(target: string, filters?: any): Promise<IFlowRow[]> {
        const targets = [target];
        const columnContext = await this.getColumnContext();
        const opponentIdentitySql = buildOpponentIdentitySql(columnContext);
        const opponentLabelSql = buildOpponentLabelAggregateSql(columnContext);

        const query = this.knex(MONEY_FLOW_TABLE)
            .where(function (this: Knex.QueryBuilder) {
                applySourceIdentityFilter(this, columnContext, targets);
            });

        applyDirectionFilter(query, columnContext, 'in');
        this.applyFilters(query, filters, columnContext);

        const result = await query
            .groupByRaw(opponentIdentitySql)
            .select(this.knex.raw(`${opponentIdentitySql} as source_node`))
            .select(this.knex.raw(`${opponentLabelSql} as opponent_name`))
            .select(this.knex.raw('SUM(ABS(amount)) as total'))
            .count('id as cnt')
            .orderByRaw('SUM(ABS(amount)) desc')
            .limit(1000);

        return result as any as IFlowRow[];
    }
}
