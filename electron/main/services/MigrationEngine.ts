/**
 * @file MigrationEngine.ts
 * @description 迁移引擎，负责执行数据库 DDL 操作 (创建/修改表)
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
// @ts-ignore
import logger from '../utils/logger';

export interface FieldDefinition {
    name: string;
    type: string;
    required?: boolean;
    unique?: boolean;
    defaultValue?: any;
}

/**
 * MigrationEngine
 * 负责执行数据库 DDL 操作 (Create/Alter Table)
 */
import { injectable } from 'inversify';

/**
 * MigrationEngine
 * 负责执行数据库 DDL 操作 (Create/Alter Table)
 */
@injectable()
export class MigrationEngine {
    // private knex: Knex;

    // constructor(knex: Knex) {
    //     this.knex = knex;
    // }

    /**
     * 创建新表
     * @param {string} tableName 表名
     * @param {Array} fields 字段定义列表 [{name, type, required, unique}]
     */
    async createTable(knex: Knex, tableName: string, fields: FieldDefinition[]): Promise<boolean> {
        try {
            const exists = await knex.schema.hasTable(tableName);
            if (exists) {
                // throw new Error(`Table ${tableName} already exists`);
                logger.info(`[Migration] Table ${tableName} already exists, skipping creation.`);
                return false;
            }

            await knex.schema.createTable(tableName, (table) => {
                // 默认主键
                table.increments('id').primary();

                // 标准字段
                table.timestamp('created_at').defaultTo(knex.fn.now());
                table.timestamp('updated_at').defaultTo(knex.fn.now());

                // 业务字段
                fields.forEach(field => {
                    this._addFieldToTable(table, field);
                });
            });

            logger.info(`[Migration] Table ${tableName} created successfully`);
            return true;
        } catch (error: any) {
            logger.error(`[Migration] Failed to create table ${tableName}: ${error.message}`);
            throw error;
        }
    }

    /**
     * 向现有表添加字段
     */
    async addColumn(knex: Knex, tableName: string, field: FieldDefinition): Promise<boolean> {
        try {
            const hasColumn = await knex.schema.hasColumn(tableName, field.name);
            if (hasColumn) {
                // throw new Error(`Column ${field.name} already exists in ${tableName}`);
                return false;
            }

            await knex.schema.table(tableName, (table) => {
                this._addFieldToTable(table, field);
            });

            logger.info(`[Migration] Column ${field.name} added to ${tableName}`);
            return true;
        } catch (error: any) {
            logger.error(`[Migration] Failed to add column ${field.name}: ${error.message}`);
            throw error;
        }
    }

    /**
     * 内部方法：根据类型映射字段
     */
    private _addFieldToTable(table: Knex.CreateTableBuilder | Knex.TableBuilder, field: FieldDefinition): void {
        let col: Knex.ColumnBuilder;

        switch (field.type.toLowerCase()) {
            case 'text':
            case 'string':
                col = table.string(field.name);
                break;
            case 'integer':
            case 'int':
                col = table.integer(field.name);
                break;
            case 'real':
            case 'float':
            case 'number':
                col = table.float(field.name);
                break;
            case 'boolean':
                col = table.boolean(field.name);
                break;
            case 'date':
            case 'datetime':
                col = table.dateTime(field.name);
                break;
            case 'json':
                col = table.json(field.name);
                break;
            default:
                col = table.string(field.name); // 默认为字符串
        }

        if (field.required) {
            col.notNullable();
        }

        if (field.unique) {
            col.unique();
        }

    }
}

export default MigrationEngine;
