/**
 * @file TransactionRepository.ts
 * @description 交易记录仓储类，处理银行交易数据的查询和统计
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
import { BaseRepository } from './BaseRepository';

export interface TransactionEntity {
    id?: number;
    case_id?: number;
    // 基于数据模式的通用字段和典型银行数据
    transaction_time?: string;
    transaction_amount?: number;
    balance_after?: number;
    counterparty_name?: string;
    counterparty_account?: string;
    my_account?: string; // 或 account_number
    remarks?: string; // 或 summary, digest
    row_hash?: string;
    extra_data?: string | any; // 数据库中为 JSON 字符串，逻辑中为对象
    created_at?: string;
    updated_at?: string;

    // 允许 CSV 导入的动态字段
    [key: string]: any;
}

export class TransactionRepository extends BaseRepository<TransactionEntity> {
    protected tableName = 'bank_transactions';

    constructor() {
        super(false); // 案件数据库
    }

    /**
     * 按账号查找交易（本人或对方）
     * 这对于构建关系很有用
     */
    async findByAccount(account: string, context: string | Knex): Promise<TransactionEntity[]> {
        const knex = this.getKnex(context);
        return knex(this.tableName)
            .where('opponent_card_number', account)
            .orWhere('card_number', account);
    }

    /**
     * 查找涉及特定对手名称的交易
     */
    async findByCounterpartyName(name: string, context: string | Knex): Promise<TransactionEntity[]> {
        const knex = this.getKnex(context);
        return knex(this.tableName)
            .where('opponent_name', name);
    }

    /**
     * 聚合转账统计信息用于关系构建
     */
    async getTransferStats(context: string | Knex): Promise<any[]> {
        const knex = this.getKnex(context);

        // 注意：索引应在事务开始前通过 initIndexes() 初始化
        // 以避免 SQLITE_ERROR: cannot commit - no transaction is active (由于 DDL 隐式提交导致)

        return knex(this.tableName)
            .select(
                knex.raw('COALESCE(card_number, account) as source'),
                knex.raw('MAX(opponent_name) as target_name'),
                'opponent_card_number as target_account',
                knex.raw('COUNT(*) as count'),
                knex.raw('SUM(ABS(amount)) as total_amount')
            )
            .whereNotNull('opponent_card_number')
            .groupByRaw('COALESCE(card_number, account), opponent_card_number');
    }

    /**
     * 确保必要的索引存在以提高性能
     * 应在事务外部调用
     */
    async initIndexes(knex: Knex): Promise<void> {
        try {
            const hasCardIndex = await this.hasIndex(knex, 'idx_bank_card_number');
            if (!hasCardIndex) {
                await knex.schema.alterTable(this.tableName, (table) => {
                    table.index(['card_number'], 'idx_bank_card_number');
                });
            }

            const hasOpponentIndex = await this.hasIndex(knex, 'idx_bank_opponent_card');
            if (!hasOpponentIndex) {
                await knex.schema.alterTable(this.tableName, (table) => {
                    table.index(['opponent_card_number'], 'idx_bank_opponent_card');
                });
            }
        } catch (e) {
            // 忽略索引创建错误（例如，如果并行执行尝试创建相同的索引）
            console.warn('[TransactionRepository] 索引创建检查失败 (非致命)', e);
        }
    }

    private async hasIndex(knex: Knex, indexName: string): Promise<boolean> {
        const result = await knex.raw(`SELECT name FROM sqlite_master WHERE type='index' AND name=?`, [indexName]);
        return result.length > 0;
    }
}

export default new TransactionRepository();
