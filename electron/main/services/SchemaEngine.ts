/**
 * @file SchemaEngine.ts
 * @description 架构引擎，负责管理数据表元数据，支持动态表结构发现、编辑和同步
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
// @ts-ignore
import * as logger from '../utils/logger';
import { FieldDefinition } from './MigrationEngine';
import { TABLE_DISPLAY_NAMES, FIELD_DISPLAY_NAMES, INTERNAL_TABLES } from '../config/SchemaConstants';
import { injectable } from 'inversify';
import { getMainKnex } from '../database/knex';

export interface SchemaField extends FieldDefinition {
    displayName?: string;
    primaryKey?: boolean;
}

export interface SchemaDefinition {
    id?: number;
    name: string;
    display_name: string;
    fields: SchemaField[] | string;
    description?: string;
    is_system?: boolean;
    db_type?: string;
    created_at?: string;
    updated_at?: string;
}

export interface SyncResult {
    synced: number;
    updated: number;
    total?: number;
    tables?: string[];
}

/**
 * SchemaEngine
 * 负责管理数据表元数据，支持动态表结构发现和编辑
 */

/**
 * SchemaEngine
 * 负责管理数据库架构定义 (Schema Definitions)
 */
@injectable()
export class SchemaEngine {
    private knex!: Knex;
    private systemTableName: string;
    private internalTables: string[];

    constructor() {
        this.systemTableName = 'sys_schemas';
        this.internalTables = INTERNAL_TABLES;
    }

    /**
     * 初始化：确保系统表存在，并同步现有表
     */
    async init(): Promise<void> {
        try {
            this.knex = getMainKnex();
            const exists = await this.knex.schema.hasTable(this.systemTableName);
            if (!exists) {
                await this.knex.schema.createTable(this.systemTableName, (table) => {
                    table.increments('id').primary();
                    table.string('name').unique().notNullable();
                    table.string('display_name').notNullable();
                    table.json('fields').notNullable();
                    table.text('description');
                    table.boolean('is_system').defaultTo(false);
                    table.string('db_type').defaultTo('main');
                    table.timestamp('created_at').defaultTo(this.knex.fn.now());
                    table.timestamp('updated_at').defaultTo(this.knex.fn.now());
                });
                logger.info(`[SchemaEngine] System table ${this.systemTableName} created`);
            } else {
                // 检查并添加缺失的列
                const columns: any[] = await this.knex.raw(`PRAGMA table_info('${this.systemTableName}')`);
                const columnNames = columns.map(c => c.name);
                if (!columnNames.includes('db_type')) {
                    await this.knex.schema.alterTable(this.systemTableName, (table) => {
                        table.string('db_type').defaultTo('main');
                    });
                    logger.info(`[SchemaEngine] Added db_type column`);
                }
            }
            await this.syncExistingTables();
        } catch (error: any) {
            logger.error(`[SchemaEngine] Init failed: ${error.message}`);
            throw error;
        }
    }

    /**
     * 同步数据库中现有的表到 sys_schemas
     */
    async syncExistingTables(): Promise<SyncResult> {
        try {
            const tables: any[] = await this.knex.raw(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
            );
            const tableNames = tables.map(t => t.name).filter(name => !this.internalTables.includes(name));
            logger.info(`[SchemaEngine] Found ${tableNames.length} tables to sync: ${tableNames.join(', ')}`);

            let newCount = 0, updatedCount = 0;
            for (const tableName of tableNames) {
                const result = await this._syncTable(this.knex, tableName, tableName, 'main', true);
                if (result === 'created') newCount++;
                else if (result === 'updated') updatedCount++;
            }
            return { synced: newCount, updated: updatedCount, total: tableNames.length };
        } catch (error: any) {
            logger.error(`[SchemaEngine] Sync failed: ${error.message}`);
            throw error;
        }
    }

    /**
     * 同步案件数据库中的表
     */
    async syncCaseTables(caseKnex: Knex, caseId: number | string): Promise<SyncResult> {
        try {
            const tables: any[] = await caseKnex.raw(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
            );
            const tableNames = tables.map(t => t.name).filter(name => !this.internalTables.includes(name));
            logger.info(`[SchemaEngine] Found ${tableNames.length} case tables: ${tableNames.join(', ')}`);

            const synced: string[] = [], updated: string[] = [];
            for (const tableName of tableNames) {
                const schemaName = `case_${tableName}`;
                const result = await this._syncTable(caseKnex, tableName, schemaName, 'case', false);
                if (result === 'created') synced.push(tableName);
                else if (result === 'updated') updated.push(tableName);
            }
            return { synced: synced.length, updated: updated.length, tables: [...synced, ...updated] };
        } catch (error: any) {
            logger.error(`[SchemaEngine] Case sync failed: ${error.message}`);
            throw error;
        }
    }

    /**
     * 核心同步逻辑：同步单个表结构到 sys_schemas
     * @param sourceKnex 源数据库连接 (主库或案件库)
     * @param physicalTableName 物理表名
     * @param schemaName 在 sys_schemas 中的名称 (主库同物理名，案件库加前缀)
     * @param dbType 数据库类型 ('main' | 'case')
     * @param isSystem 是否为系统表
     * @returns 'created' | 'updated' | 'skipped'
     */
    private async _syncTable(
        sourceKnex: Knex,
        physicalTableName: string,
        schemaName: string,
        dbType: string,
        isSystem: boolean
    ): Promise<'created' | 'updated' | 'skipped'> {
        try {
            const displayName = this._generateDisplayName(physicalTableName);
            const existing = await this.knex(this.systemTableName).where('name', schemaName).first();

            if (!existing) {
                const columns: any[] = await sourceKnex.raw(`PRAGMA table_info('${physicalTableName}')`);
                const fields = columns.map(col => ({
                    name: col.name,
                    type: this._sqliteTypeToFieldType(col.type),
                    displayName: this._generateFieldDisplayName(col.name),
                    required: col.notnull === 1,
                    primaryKey: col.pk === 1
                })).filter(f => !['id', 'created_at', 'updated_at'].includes(f.name));

                await this.knex(this.systemTableName).insert({
                    name: schemaName,
                    display_name: displayName,
                    fields: JSON.stringify(fields),
                    description: dbType === 'case' ? `案件数据表: ${physicalTableName}` : `自动发现的表: ${physicalTableName}`,
                    is_system: isSystem,
                    db_type: dbType
                });
                logger.info(`[SchemaEngine] Synced new table: ${schemaName}`);
                return 'created';
            } else {
                // 检查是否需要更新显示名或字段显示名
                let needsUpdate = false;
                const updates: any = { updated_at: this.knex.fn.now() };

                // 1. 检查表显示名
                if (existing.display_name !== displayName) {
                    updates.display_name = displayName;
                    needsUpdate = true;
                }

                // 2. 检查字段显示名
                try {
                    const currentFields: SchemaField[] = typeof existing.fields === 'string' ? JSON.parse(existing.fields) : existing.fields;
                    let fieldsChanged = false;

                    const updatedFields = currentFields.map(field => {
                        const newDisplayName = this._generateFieldDisplayName(field.name);
                        // 只有当当前显示名等于字段名（未修改）且新显示名不同时才更新
                        if (field.displayName === field.name && newDisplayName !== field.name) {
                            fieldsChanged = true;
                            return { ...field, displayName: newDisplayName };
                        }
                        return field;
                    });

                    if (fieldsChanged) {
                        updates.fields = JSON.stringify(updatedFields);
                        needsUpdate = true;
                    }
                } catch (e: any) {
                    logger.warn(`[SchemaEngine] Failed to parse fields for ${schemaName}: ${e.message}`);
                }

                if (needsUpdate) {
                    await this.knex(this.systemTableName).where('name', schemaName).update(updates);
                    logger.info(`[SchemaEngine] Updated schema for: ${schemaName}`);
                    return 'updated';
                }
                return 'skipped';
            }
        } catch (err: any) {
            logger.error(`[SchemaEngine] Failed to sync table ${schemaName}: ${err.message}`);
            return 'skipped';
        }
    }

    async getSchemas(): Promise<SchemaDefinition[]> {
        try {
            const schemas = await this.knex(this.systemTableName).select('*');
            return schemas.map(s => ({
                ...s,
                fields: typeof s.fields === 'string' ? JSON.parse(s.fields) : s.fields
            }));
        } catch (error: any) {
            logger.error(`[SchemaEngine] Failed to get schemas: ${error.message}`);
            throw error;
        }
    }

    async getSchemaByName(name: string): Promise<SchemaDefinition | null> {
        try {
            const schema = await this.knex(this.systemTableName).where('name', name).first();
            if (!schema) return null;
            return {
                ...schema,
                fields: typeof schema.fields === 'string' ? JSON.parse(schema.fields) : schema.fields
            };
        } catch (error: any) {
            logger.error(`[SchemaEngine] Failed to get schema ${name}: ${error.message}`);
            throw error;
        }
    }

    async updateSchema(name: string, changes: any): Promise<any> {
        const trx = await this.knex.transaction();
        try {
            const schema = await trx(this.systemTableName).where('name', name).first();
            if (!schema) throw new Error(`Schema ${name} not found`);

            const currentFields: SchemaField[] = typeof schema.fields === 'string' ? JSON.parse(schema.fields) : schema.fields;
            let updatedFields = [...currentFields];

            // 检查是否是案件表 (case_ 前缀)
            const isCaseTable = name.startsWith('case_') || schema.db_type === 'case';

            if (changes.addFields && changes.addFields.length > 0) {
                if (isCaseTable) {
                    // 案件表：只更新元数据，物理表在案件数据库中，需要单独处理
                    logger.warn(`[SchemaEngine] Case table ${name}: metadata only update (physical table in case DB)`);
                    for (const field of changes.addFields) {
                        updatedFields.push(field);
                    }
                } else {
                    // 主库表：同时更新物理表和元数据
                    const realTableName = name;
                    for (const field of changes.addFields) {
                        await trx.schema.alterTable(realTableName, (table) => {
                            this._addFieldToTable(table, field);
                        });
                        updatedFields.push(field);
                    }
                }
            }

            if (changes.removeFields && changes.removeFields.length > 0) {
                updatedFields = updatedFields.filter(f => !changes.removeFields.includes(f.name));
            }

            if (changes.modifyFields && changes.modifyFields.length > 0) {
                for (const modifiedField of changes.modifyFields) {
                    const index = updatedFields.findIndex(f => f.name === modifiedField.name);
                    if (index !== -1) {
                        // 只更新允许修改的属性，保留原有的 name 和 type (如果未提供)
                        updatedFields[index] = {
                            ...updatedFields[index],
                            displayName: modifiedField.displayName || updatedFields[index].displayName,
                            required: modifiedField.required !== undefined ? modifiedField.required : updatedFields[index].required,
                            primaryKey: modifiedField.primaryKey !== undefined ? modifiedField.primaryKey : updatedFields[index].primaryKey,
                            // 如果提供了 type，也更新元数据（注意：物理表类型不会改变）
                            type: modifiedField.type || updatedFields[index].type
                        };
                    }
                }
            }

            await trx(this.systemTableName).where('name', name).update({
                fields: JSON.stringify(updatedFields),
                display_name: changes.display_name || schema.display_name,
                description: changes.description !== undefined ? changes.description : schema.description,
                updated_at: trx.fn.now()
            });

            await trx.commit();
            return { name, display_name: changes.display_name || schema.display_name, fields: updatedFields };
        } catch (error: any) {
            await trx.rollback();
            logger.error(`[SchemaEngine] Failed to update schema ${name}: ${error.message}`);
            throw error;
        }
    }

    async createSchema(schemaDef: SchemaDefinition): Promise<SchemaDefinition> {
        const trx = await this.knex.transaction();
        try {
            const existing = await trx(this.systemTableName).where('name', schemaDef.name).first();
            if (existing) throw new Error(`Schema ${schemaDef.name} already exists`);

            const tableExists = await trx.schema.hasTable(schemaDef.name);
            if (tableExists) throw new Error(`Table ${schemaDef.name} already exists`);

            const [id] = await trx(this.systemTableName).insert({
                name: schemaDef.name,
                display_name: schemaDef.display_name || schemaDef.name,
                fields: JSON.stringify(schemaDef.fields || []),
                description: schemaDef.description,
                is_system: false,
                db_type: 'main'
            });

            await trx.schema.createTable(schemaDef.name, (table) => {
                table.increments('id').primary();
                table.timestamp('created_at').defaultTo(this.knex.fn.now());
                table.timestamp('updated_at').defaultTo(this.knex.fn.now());
                table.integer('case_id').index();
                ((schemaDef.fields as SchemaField[]) || []).forEach(field => this._addFieldToTable(table, field));
            });

            await trx.commit();
            return { id, name: schemaDef.name, display_name: schemaDef.display_name || schemaDef.name, fields: schemaDef.fields as SchemaField[] || [], is_system: false };
        } catch (error: any) {
            await trx.rollback();
            logger.error(`[SchemaEngine] Failed to create schema: ${error.message}`);
            throw error;
        }
    }

    async deleteSchema(name: string, dropTable: boolean = false): Promise<{ deleted: boolean, tableName: string }> {
        const trx = await this.knex.transaction();
        try {
            await trx(this.systemTableName).where('name', name).delete();
            if (dropTable) {
                await trx.schema.dropTableIfExists(name);
            }
            await trx.commit();
            return { deleted: true, tableName: name };
        } catch (error: any) {
            await trx.rollback();
            logger.error(`[SchemaEngine] Failed to delete schema ${name}: ${error.message}`);
            throw error;
        }
    }

    private _addFieldToTable(table: Knex.CreateTableBuilder | Knex.TableBuilder, field: SchemaField): void {
        let col: Knex.ColumnBuilder;
        switch ((field.type || 'string').toLowerCase()) {
            case 'text': case 'string': col = table.string(field.name); break;
            case 'integer': case 'int': col = table.integer(field.name); break;
            case 'real': case 'float': case 'number': col = table.float(field.name); break;
            case 'boolean': col = table.boolean(field.name); break;
            case 'date': case 'datetime': col = table.dateTime(field.name); break;
            case 'json': col = table.json(field.name); break;
            default: col = table.string(field.name);
        }
        if (field.required) col.notNullable();
        if (field.unique) col.unique();
    }

    private _sqliteTypeToFieldType(sqliteType: string): string {
        const type = (sqliteType || 'TEXT').toUpperCase();
        if (type.includes('INT')) return 'integer';
        if (type.includes('REAL') || type.includes('FLOAT') || type.includes('DOUBLE')) return 'float';
        if (type.includes('BOOL')) return 'boolean';
        if (type.includes('DATE') || type.includes('TIME')) return 'datetime';
        if (type.includes('BLOB') || type.includes('JSON')) return 'json';
        return 'string';
    }

    private _generateDisplayName(tableName: string): string {
        return TABLE_DISPLAY_NAMES[tableName] || tableName;
    }

    private _generateFieldDisplayName(fieldName: string): string {
        return FIELD_DISPLAY_NAMES[fieldName] || fieldName;
    }
}

export default SchemaEngine;
