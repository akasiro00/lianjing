/**
 * @file indexes.ts
 * @description 负责数据库索引的创建和维护，包括全局表和案件专用表的索引。
 */

import { Knex } from 'knex';
import * as logger from '../../utils/logger';

/**
 * 确保全局表索引 (主数据库)
 */
export async function ensureGlobalIndexes(knex: Knex): Promise<void> {
    try {
        // cases 表索引
        if (await knex.schema.hasTable('cases')) {
            const indices = [
                { columns: ['case_name'], name: 'idx_cases_name' },
                { columns: ['case_number'], name: 'idx_cases_number' },
                { columns: ['created_time'], name: 'idx_cases_created_time' },
                { columns: ['closed_status'], name: 'idx_cases_status' }
            ];

            for (const idx of indices) {
                await ensureIndex(knex, 'cases', idx.columns, idx.name);
            }
        }
    } catch (error: any) {
        logger.error('[DB] Failed to ensure global indexes', { error: error.message });
    }
}

/**
 * 确保案件专用表索引 (案件数据库)
 */
export async function ensureCaseIndexes(knex: Knex): Promise<void> {
    try {
        // 1. 通话记录
        if (await knex.schema.hasTable('call_records')) {
            const indices = [
                { columns: ['call_time'], name: 'idx_call_time' },
                { columns: ['other_number'], name: 'idx_call_other_number' },
                { columns: ['user_number'], name: 'idx_call_user_number' },
                { columns: ['owner_name'], name: 'idx_call_owner_name' }
            ];
            for (const idx of indices) {
                await ensureIndex(knex, 'call_records', idx.columns, idx.name);
            }
        }

        // 2. 银行记录 (或 bank_transactions)
        // 检查使用的表名 (DataSchema 通常使用 'bank_records' 或基于配置)
        // 我们将尝试两个常用名称
        const bankTables = ['bank_records', 'bank_transactions'];
        for (const tableName of bankTables) {
            if (await knex.schema.hasTable(tableName)) {
                const indices = [
                    { columns: ['transaction_time'], name: `idx_${tableName}_time` },
                    { columns: ['counterparty_name'], name: `idx_${tableName}_cp_name` },
                    { columns: ['counterparty_account'], name: `idx_${tableName}_cp_account` },
                    { columns: ['amount'], name: `idx_${tableName}_amount` },
                    { columns: ['account_number'], name: `idx_${tableName}_account` },
                    { columns: ['card_number', 'id'], name: `idx_${tableName}_card_id` },
                    { columns: ['account', 'id'], name: `idx_${tableName}_account_id` },
                    { columns: ['card_number', 'transaction_time', 'id'], name: `idx_${tableName}_card_time_id` },
                    { columns: ['account', 'transaction_time', 'id'], name: `idx_${tableName}_account_time_id` }
                ];
                for (const idx of indices) {
                    await ensureIndex(knex, tableName, idx.columns, idx.name);
                }
                await ensureBankIdentityIndex(knex, tableName);
                await ensureCommonTransactionFeatureIndex(knex, tableName);
            }
        }
        if (await knex.schema.hasTable('call_logs')) {
            const indices = [
                { columns: ['call_time', 'id'], name: 'idx_call_logs_time_id' },
                { columns: ['other_number'], name: 'idx_call_logs_other_number' },
                { columns: ['phone'], name: 'idx_call_logs_phone' },
                { columns: ['account_name'], name: 'idx_call_logs_account_name' }
            ];
            for (const idx of indices) {
                await ensureIndex(knex, 'call_logs', idx.columns, idx.name);
            }
        }

        // 3. profile_entities (创建时已索引，但再次检查)
        if (await knex.schema.hasTable('profile_entities')) {
            await ensureIndex(knex, 'profile_entities', ['name'], 'idx_profile_name');
            await ensureIndex(knex, 'profile_entities', ['id_card'], 'idx_profile_id_card');
        }

    } catch (error: any) {
        logger.error('[DB] Failed to ensure case indexes', { error: error.message });
    }
}

/**
 * 辅助函数：如果不存在则创建索引
 */
async function ensureIndex(knex: Knex, tableName: string, columns: string[], indexName: string): Promise<void> {
    try {
        // 首先检查列是否存在
        const tableInfo = await knex.raw(`PRAGMA table_info(${tableName})`);
        const existingColumns = tableInfo.map((c: any) => c.name);
        const missingCols = columns.filter(c => !existingColumns.includes(c));

        if (missingCols.length > 0) {
            // logger.debug(`[DB] Skipping index ${indexName} on ${tableName}: columns missing ${missingCols.join(',')}`);
            return;
        }

        // 检查索引是否存在 (SQLite 专用)
        const result = await knex.raw(`SELECT name FROM sqlite_master WHERE type='index' AND name=?`, [indexName]);
        if (result.length === 0) {
            await knex.schema.alterTable(tableName, (table) => {
                table.index(columns, indexName);
            });
            logger.info(`[DB] Created index ${indexName} on ${tableName}`);
        }
    } catch (error: any) {
        // 如果是竞态条件导致的"索引已存在"错误，则忽略
        if (!error.message.includes('already exists')) {
            logger.warn(`[DB] Failed to create index ${indexName} on ${tableName}`, { error: error.message });
        }
    }
}

async function ensureBankIdentityIndex(knex: Knex, tableName: string): Promise<void> {
    const indexName = `idx_${tableName}_bank_identity_id`;
    try {
        const tableInfo = await knex.raw(`PRAGMA table_info(${quoteIdentifier(tableName)})`);
        const existingColumns = new Set(tableInfo.map((column: any) => String(column.name)));
        const cardFields = ['card_number', 'account'].filter(field => existingColumns.has(field));
        if (!existingColumns.has('id') || cardFields.length === 0) return;

        const existing = await knex.raw(
            'SELECT name FROM sqlite_master WHERE type = ? AND name = ?',
            ['index', indexName],
        );
        if (existing.length > 0) return;

        await knex.raw(`
            CREATE INDEX ${quoteIdentifier(indexName)}
            ON ${quoteIdentifier(tableName)} (
                ${normalizedTextExpression(cardFields)},
                ${quoteIdentifier('id')}
            )
        `);
        logger.info(`[DB] Created index ${indexName} on ${tableName}`);
    } catch (error: any) {
        if (!error.message.includes('already exists')) {
            logger.warn(`[DB] Failed to create index ${indexName} on ${tableName}`, { error: error.message });
        }
    }
}

async function ensureCommonTransactionFeatureIndex(knex: Knex, tableName: string): Promise<void> {
    const indexName = `idx_${tableName}_common_feature`;
    try {
        const tableInfo = await knex.raw(`PRAGMA table_info(${quoteIdentifier(tableName)})`);
        const existingColumns = new Set(tableInfo.map((column: any) => String(column.name)));
        const cardFields = ['card_number', 'account'].filter(field => existingColumns.has(field));
        const commonFields = ['opponent_name', 'opponent_account', 'opponent_card_number']
            .filter(field => existingColumns.has(field));
        if (!existingColumns.has('id') || cardFields.length === 0 || commonFields.length === 0) return;

        const existing = await knex.raw(
            'SELECT name FROM sqlite_master WHERE type = ? AND name = ?',
            ['index', indexName],
        );
        if (existing.length > 0) return;

        await knex.raw(`
            CREATE INDEX ${quoteIdentifier(indexName)}
            ON ${quoteIdentifier(tableName)} (
                ${normalizedTextExpression(cardFields)},
                ${normalizedTextExpression(commonFields)},
                ${quoteIdentifier('id')}
            )
        `);
        logger.info(`[DB] Created index ${indexName} on ${tableName}`);
    } catch (error: any) {
        if (!error.message.includes('already exists')) {
            logger.warn(`[DB] Failed to create index ${indexName} on ${tableName}`, { error: error.message });
        }
    }
}

function normalizedTextExpression(fields: string[]): string {
    const expressions = fields.map(
        field => `NULLIF(TRIM(CAST(${quoteIdentifier(field)} AS TEXT)), '')`,
    );
    return `COALESCE(${expressions.join(', ')}, '')`;
}

function quoteIdentifier(value: string): string {
    return `"${value.replace(/"/g, '""')}"`;
}
