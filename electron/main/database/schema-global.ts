/**
 * @file schema-global.ts
 * @description 全局表结构定义模块，负责 cases、global_configs 等全局表的创建和迁移。
 * @author xq (refactored)
 */

import { Knex } from 'knex';
import * as logger from '../utils/logger';
import { ensureGlobalIndexes } from './migrations/indexes';
import { getMainKnex } from './connection';
import { ensureBuiltinImportTemplates } from './builtinImportTemplates';

/**
 * 确保全局表存在 (cases, profiles, configs)
 */
export async function ensureGlobalTables(): Promise<void> {
    const knex = getMainKnex();

    // 1. 案件表
    const casesExists = await knex.schema.hasTable('cases');
    if (!casesExists) {
        await knex.schema.createTable('cases', (table) => {
            table.increments('id').primary();
            table.string('case_name').notNullable();
            table.string('case_status').notNullable();
            table.string('case_number').notNullable().unique();
            table.timestamp('created_time').defaultTo(knex.fn.now());
            table.datetime('case_start_time');
            table.string('password');
            table.text('description');
            table.integer('closed_status').defaultTo(0);
            table.string('db_path');
        });
    }

    // 确保案件表列存在
    const columns = await knex('cases').columnInfo();
    if (!columns.closed_status) {
        await knex.schema.alterTable('cases', (table) => {
            table.integer('closed_status').defaultTo(0);
        });
    }
    if (!columns.db_path) {
        await knex.schema.alterTable('cases', (table) => {
            table.string('db_path');
        });
    }

    // 2. 分析配置表
    const profilesExists = await knex.schema.hasTable('analyzer_profiles');
    if (!profilesExists) {
        await knex.schema.createTable('analyzer_profiles', (table) => {
            table.increments('id').primary();
            table.string('name').notNullable().unique();
            table.text('configs').notNullable(); // JSON string
            table.text('description');
            table.timestamp('updated_at').defaultTo(knex.fn.now());
        });
    }

    // 3. AI 提示词模板表
    const promptsExists = await knex.schema.hasTable('ai_prompt_templates');
    if (!promptsExists) {
        await knex.schema.createTable('ai_prompt_templates', (table) => {
            table.increments('id').primary();
            table.string('scene_key').notNullable().unique();
            table.timestamp('updated_at').defaultTo(knex.fn.now());
        });
        // 5. 确保索引存在
        await ensureGlobalIndexes(knex);
    }

    // 4. 全局配置表
    const configsExists = await knex.schema.hasTable('global_configs');
    if (!configsExists) {
        await knex.schema.createTable('global_configs', (table) => {
            table.increments('id').primary();
            table.string('key').notNullable().unique();
            table.text('value');
            table.text('description');
            table.timestamp('updated_at').defaultTo(knex.fn.now());
        });
    }

    // 5. 导入映射模板表
    const templatesExists = await knex.schema.hasTable('import_validation_templates');
    if (!templatesExists) {
        await knex.schema.createTable('import_validation_templates', (table) => {
            table.increments('id').primary();
            table.string('name').notNullable();
            table.string('data_type').notNullable();
            table.json('mappings').notNullable();
            table.json('defaults');
            table.json('column_splits');
            table.json('debit_credit_mappings');
            table.string('adapter_id');
            table.string('adapter_version');
            table.string('template_key');
            table.string('source');
            table.boolean('is_system').defaultTo(false);
            table.timestamp('created_at').defaultTo(knex.fn.now());
            table.timestamp('updated_at').defaultTo(knex.fn.now());
            table.unique(['data_type', 'name']);
        });
    }

    const templateProjectionColumns = [
        ['defaults', (table: Knex.AlterTableBuilder) => table.json('defaults')],
        ['column_splits', (table: Knex.AlterTableBuilder) => table.json('column_splits')],
        ['debit_credit_mappings', (table: Knex.AlterTableBuilder) => table.json('debit_credit_mappings')],
        ['adapter_id', (table: Knex.AlterTableBuilder) => table.string('adapter_id')],
        ['adapter_version', (table: Knex.AlterTableBuilder) => table.string('adapter_version')],
        ['template_key', (table: Knex.AlterTableBuilder) => table.string('template_key')],
        ['source', (table: Knex.AlterTableBuilder) => table.string('source')],
    ] as const;

    for (const [columnName, addColumn] of templateProjectionColumns) {
        if (await knex.schema.hasColumn('import_validation_templates', columnName)) continue;
        try {
            await knex.schema.alterTable('import_validation_templates', addColumn);
        } catch (error: any) {
            // Parallel test/application startup may add the same SQLite column after hasColumn().
            if (!/duplicate column name/i.test(String(error?.message || ''))) throw error;
        }
    }

    // 6. 文档密码管理表（全局共享，用于加密 Excel 自动解密）
    const passwordsExists = await knex.schema.hasTable('document_passwords');
    if (!passwordsExists) {
        await knex.schema.createTable('document_passwords', (table) => {
            table.increments('id').primary();
            table.string('name').notNullable();
            table.string('password').notNullable().unique();
            table.integer('match_count').notNullable().defaultTo(0);
            table.timestamp('last_used_at');
            table.timestamp('created_at').defaultTo(knex.fn.now());
            table.timestamp('updated_at').defaultTo(knex.fn.now());
        });
    }

    // 7. 幂等写入/升级系统内置银行流水导入模板
    await ensureBuiltinImportTemplates(knex);
}
