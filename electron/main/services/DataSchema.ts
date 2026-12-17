/**
 * @file DataSchema.ts
 * @description Data schema facade. Field lookup, table lifecycle, FTS, and row hashing live in focused data-schema modules.
 */

import { injectable } from 'inversify';
import type { Knex } from 'knex';
import { generateDataRowHash } from './data-schema/schemaHash';
import {
    dropFtsTriggers as dropTableFtsTriggers,
    ensureFtsTriggers as ensureTableFtsTriggers,
    rebuildTableFtsIndex as rebuildFtsIndexForTable,
} from './data-schema/schemaFts';
import {
    getSchemaFields as loadSchemaFields,
    getTableName as resolveTableName,
    validateFields as validateSchemaFields,
} from './data-schema/schemaFields';
import {
    addColumnFromField,
    checkSchemaHealth as checkTableSchemaHealth,
    createHardcodedTable,
    createTableSchema,
    ensureTableExists as ensureSchemaTableExists,
    getRequiredColumnsForType as loadRequiredColumnsForType,
    migrateTable as migrateSchemaTable,
} from './data-schema/schemaTableManager';

@injectable()
export default class DataSchema {
    private static readonly defaultInstance = new DataSchema();

    static getTableName(dataType: string): Promise<string> {
        return DataSchema.defaultInstance.getTableName(dataType);
    }

    static generateRowHash(row: any, typeConfig: any, dataType: string): string {
        return DataSchema.defaultInstance.generateRowHash(row, typeConfig, dataType);
    }

    async getTableName(dataType: string): Promise<string> {
        return resolveTableName(dataType);
    }

    async getSchemaFields(dataType: string): Promise<any[]> {
        return loadSchemaFields(dataType);
    }

    async validateFields(dataType: string, requestedFields: string[]): Promise<string[]> {
        return validateSchemaFields(dataType, requestedFields);
    }

    async ensureTableExists(knex: Knex, tableName: string, dataType: string): Promise<void> {
        return ensureSchemaTableExists(knex, tableName, dataType);
    }

    async ensureFtsTriggers(knex: Knex, tableName: string, dataType: string): Promise<void> {
        return ensureTableFtsTriggers(knex, tableName, dataType);
    }

    async dropFtsTriggers(knex: Knex, tableName: string): Promise<void> {
        return dropTableFtsTriggers(knex, tableName);
    }

    async rebuildTableFtsIndex(knex: Knex, tableName: string, dataType: string): Promise<void> {
        return rebuildFtsIndexForTable(knex, tableName, dataType);
    }

    async _createTableSchema(
        knex: Knex,
        tableName: string,
        dataType: string,
        extraColumns: any[] = [],
    ): Promise<void> {
        return createTableSchema(knex, tableName, dataType, extraColumns);
    }

    async checkSchemaHealth(knex: Knex, tableName: string, dataType: string): Promise<boolean> {
        return checkTableSchemaHealth(knex, tableName, dataType);
    }

    async migrateTable(knex: Knex, tableName: string, dataType: string): Promise<void> {
        return migrateSchemaTable(knex, tableName, dataType);
    }

    _createHardcodedTable(table: Knex.CreateTableBuilder, typeConfig: any): void {
        createHardcodedTable(table, typeConfig);
    }

    _addColumnFromField(table: Knex.CreateTableBuilder, field: any): void {
        addColumnFromField(table, field);
    }

    async getRequiredColumnsForType(dataType: string): Promise<Record<string, { type: string }>> {
        return loadRequiredColumnsForType(dataType);
    }

    generateRowHash(row: any, typeConfig: any, dataType: string): string {
        return generateDataRowHash(row, typeConfig, dataType);
    }
}
