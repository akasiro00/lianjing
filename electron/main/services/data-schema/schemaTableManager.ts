import type { Knex } from 'knex';
import * as logger from '../../utils/logger';
import { getDataConfig } from './dataConfig';
import { ensureFtsTriggers } from './schemaFts';
import { getSchemaFields } from './schemaFields';
import { assertSafeSqlIdentifier, quoteSqlIdentifier } from './sqlIdentifier';
import { PROVENANCE_COLUMNS, PROVENANCE_TABLE, ensureProvenanceColumns } from '../processors/rowProvenance';

const RESERVED_COLUMNS = ['id', 'case_id', 'row_hash', 'extra_data', 'created_at', 'updated_at'];
// 来源列（审查报告 M-9）不在 DataConfig 字段里，迁移时按标准列保留
const STANDARD_COLUMNS = ['id', 'case_id', 'row_hash', 'extra_data', 'created_at', 'updated_at', ...Object.keys(PROVENANCE_COLUMNS)];

export async function ensureTableExists(knex: Knex, tableName: string, dataType: string): Promise<void> {
    tableName = assertSafeSqlIdentifier(tableName, '数据表名');
    dataType = assertSafeSqlIdentifier(dataType, '数据类型 key');
    const tableSql = quoteSqlIdentifier(tableName, '数据表名');
    const exists = await knex.schema.hasTable(tableName);

    if (!exists) {
        await createTableSchema(knex, tableName, dataType);
    } else {
        const shouldMigrate = await checkSchemaHealth(knex, tableName, dataType);
        if (shouldMigrate) {
            logger.info(`[DataSchema] Schema mismatch detected for ${tableName}, starting migration...`);
            await migrateTable(knex, tableName, dataType);
        }

        const tableInfo = await knex.raw(`PRAGMA table_info(${tableSql})`);
        const existingColumns = tableInfo.map((column: any) => column.name);

        if (!existingColumns.includes('extra_data')) {
            await knex.raw(`ALTER TABLE ${tableSql} ADD COLUMN ${quoteSqlIdentifier('extra_data')} TEXT`);
            existingColumns.push('extra_data');
        }

        if (!existingColumns.includes('row_hash')) {
            await knex.raw(`ALTER TABLE ${tableSql} ADD COLUMN ${quoteSqlIdentifier('row_hash')} TEXT`);
            existingColumns.push('row_hash');
        }

        const requiredColumns = await getRequiredColumnsForType(dataType);
        for (const [columnName, columnDef] of Object.entries(requiredColumns)) {
            if (!existingColumns.includes(columnName)) {
                const columnSql = quoteSqlIdentifier(columnName, '字段名');
                await knex.raw(`ALTER TABLE ${tableSql} ADD COLUMN ${columnSql} ${getSqlType(columnDef.type)}`);
                existingColumns.push(columnName);
                logger.info(`[DataSchema] Added missing column ${columnName} to ${tableName}`);
            }
        }
    }

    await ensureFtsTriggers(knex, tableName, dataType);
    await ensureRowHashUniqueIndex(knex, tableName);
    if (tableName === PROVENANCE_TABLE) await ensureProvenanceColumns(knex);
}

export async function createTableSchema(
    knex: Knex,
    tableName: string,
    dataType: string,
    extraColumns: any[] = [],
): Promise<void> {
    tableName = assertSafeSqlIdentifier(tableName, '数据表名');
    dataType = assertSafeSqlIdentifier(dataType, '数据类型 key');
    const schemaFields = await getSchemaFields(dataType);
    const config = await getDataConfig();
    const typeConfig = config[dataType];

    await knex.schema.createTable(tableName, (table) => {
        table.increments('id').primary();
        table.integer('case_id');

        if (schemaFields?.length > 0) {
            logger.info(`[DataSchema] Creating table ${tableName} from schema`, { fieldCount: schemaFields.length });
            for (const field of schemaFields) {
                const normalizedName = (field.name || '').trim().toLowerCase();
                if (RESERVED_COLUMNS.includes(normalizedName)) {
                    logger.info(`[DataSchema] Skipping reserved field in schema creation: ${field.name}`);
                    continue;
                }
                addColumnFromField(table, field);
            }
        } else {
            logger.info(`[DataSchema] Creating table ${tableName} using config fields`);
            createHardcodedTable(table, typeConfig);
        }

        for (const column of extraColumns || []) {
            addNullableExtraColumn(table, column);
        }

        table.string('row_hash').unique();
        table.text('extra_data');
        if (tableName === PROVENANCE_TABLE) {
            // 来源列（审查报告 M-9）；迁移时 commonColumns 会把旧表的值复制过来
            for (const column of Object.keys(PROVENANCE_COLUMNS)) {
                if (column === 'source_row') table.integer(column);
                else table.text(column);
            }
        }
        table.timestamps(true, true);
    });

    logger.info(`[DataSchema] Created table ${tableName}`);
}

export async function checkSchemaHealth(knex: Knex, tableName: string, dataType: string): Promise<boolean> {
    tableName = assertSafeSqlIdentifier(tableName, '数据表名');
    dataType = assertSafeSqlIdentifier(dataType, '数据类型 key');
    const tableSql = quoteSqlIdentifier(tableName, '数据表名');
    const config = await getDataConfig();
    const typeConfig = config[dataType];
    if (!typeConfig?.fields) {
        return false;
    }

    const tableInfo = await knex.raw(`PRAGMA table_info(${tableSql})`);
    for (const field of typeConfig.fields) {
        const fieldKey = assertSafeSqlIdentifier(field.key, '字段名');
        const column = tableInfo.find((item: any) => item.name === fieldKey);
        if (!column) {
            continue;
        }

        if (column.notnull === 1 && field.required === false) {
            logger.warn(`[DataSchema] Schema Conflict: ${tableName}.${field.key} is NOT NULL in DB but Optional in Config. Migration needed.`);
            return true;
        }
    }

    return false;
}

export async function migrateTable(knex: Knex, tableName: string, dataType: string): Promise<void> {
    tableName = assertSafeSqlIdentifier(tableName, '数据表名');
    dataType = assertSafeSqlIdentifier(dataType, '数据类型 key');
    const backupName = `${tableName}_backup_${Date.now()}`;
    const tableSql = quoteSqlIdentifier(tableName, '数据表名');
    const backupSql = quoteSqlIdentifier(backupName, '备份表名');

    try {
        const tableInfo = await knex.raw(`PRAGMA table_info(${tableSql})`);
        const oldColumns = tableInfo.map((column: any) => ({ name: column.name, type: column.type }));
        const config = await getDataConfig();
        const typeConfig = config[dataType];
        const configKeys = typeConfig?.fields
            ? typeConfig.fields.map((field: any) => assertSafeSqlIdentifier(field.key, '字段名'))
            : [];
        const zombieColumns = oldColumns.filter((column: any) => (
            !configKeys.includes(column.name)
            && !STANDARD_COLUMNS.includes(column.name)
        ));

        logger.info(`[DataSchema] Migrating ${tableName}. Backup: ${backupName}. Zombie Cols: ${zombieColumns.length}`, {
            oldColumns: oldColumns.map((column: any) => column.name),
            configKeys,
        });

        await knex.transaction(async (trx) => {
            await trx.schema.renameTable(tableName, backupName);
            await trx.raw(`DROP INDEX IF EXISTS ${quoteSqlIdentifier(`${tableName}_row_hash_unique`, '索引名')}`);
            await createTableSchema(trx, tableName, dataType, zombieColumns);

            const targetColumns = [...configKeys, ...STANDARD_COLUMNS, ...zombieColumns.map((column: any) => column.name)];
            const oldColumnNames = oldColumns.map((column: any) => column.name);
            const commonColumns = targetColumns.filter((column: string) => oldColumnNames.includes(column));

            if (commonColumns.length > 0) {
                const columnsSql = commonColumns.map((column: string) => quoteSqlIdentifier(column, '字段名')).join(',');
                await trx.raw(`INSERT INTO ${tableSql} (${columnsSql}) SELECT ${columnsSql} FROM ${backupSql}`);
                logger.info(`[DataSchema] Migrated data for ${commonColumns.length} columns.`);
            }

            await trx.schema.dropTable(backupName);
        });

        logger.info(`[DataSchema] Migration completed for ${tableName}`);
    } catch (error: any) {
        logger.error(`[DataSchema] Migration FAILED for ${tableName}`, {
            error: error.message || error.code || error,
            stack: error.stack,
            details: JSON.stringify(error),
        });
        throw error;
    }
}

export function createHardcodedTable(table: Knex.CreateTableBuilder, typeConfig: any): void {
    if (!typeConfig?.fields) {
        return;
    }

    for (const field of typeConfig.fields) {
        const normalizedKey = (field.key || '').trim().toLowerCase();
        if (RESERVED_COLUMNS.includes(normalizedKey)) {
            logger.info(`[DataSchema] Skipping reserved field in hardcoded creation: ${field.key}`);
            continue;
        }

        addColumnFromField(table, {
            name: field.key,
            type: field.type,
            required: field.required,
        });
    }
}

export function addColumnFromField(table: Knex.CreateTableBuilder, field: any): void {
    const { name, type, required } = field;
    const columnName = assertSafeSqlIdentifier(name, '字段名');
    let column;

    switch ((type || 'string').toLowerCase()) {
        case 'string':
        case 'text':
            column = table.string(columnName);
            break;
        case 'integer':
        case 'int':
            column = table.integer(columnName);
            break;
        case 'float':
        case 'real':
        case 'number':
        case 'decimal':
            column = table.decimal(columnName, 15, 2);
            break;
        case 'datetime':
        case 'date':
            column = table.datetime(columnName);
            break;
        case 'boolean':
            column = table.boolean(columnName);
            break;
        case 'json':
            column = table.json(columnName);
            break;
        default:
            column = table.string(columnName);
    }

    if (required) {
        column.notNullable();
    }
}

export async function getRequiredColumnsForType(dataType: string): Promise<Record<string, { type: string }>> {
    const columns: Record<string, { type: string }> = {};
    const config = await getDataConfig();
    const typeConfig = config[dataType];

    if (typeConfig?.fields) {
        for (const field of typeConfig.fields) {
            const fieldKey = assertSafeSqlIdentifier(field.key, '字段名');
            columns[fieldKey] = { type: field.type };
        }
        columns.row_hash = { type: 'string' };
    }

    return columns;
}

async function ensureRowHashUniqueIndex(knex: Knex, tableName: string): Promise<void> {
    try {
        tableName = assertSafeSqlIdentifier(tableName, '数据表名');
        const tableSql = quoteSqlIdentifier(tableName, '数据表名');
        const rowHashIndexName = quoteSqlIdentifier(`${tableName}_row_hash_idx`, '索引名');
        const rowHashUniqueName = quoteSqlIdentifier(`${tableName}_row_hash_unique`, '索引名');
        const indices = await knex.raw(`PRAGMA index_list(${tableSql})`);
        const hasUniqueHash = indices.some((index: any) => (
            index.unique === 1
            && index.name.includes('row_hash')
        ));

        if (!hasUniqueHash) {
            logger.warn(`[DataSchema] Missing UNIQUE index on ${tableName}.row_hash. Creating now...`);
            const duplicate = await knex(tableName)
                .select('row_hash')
                .whereNotNull('row_hash')
                .andWhere('row_hash', '!=', '')
                .groupBy('row_hash')
                .havingRaw('COUNT(*) > 1')
                .first();

            if (duplicate) {
                throw new Error(`Cannot create UNIQUE index: duplicate row_hash exists (${duplicate.row_hash})`);
            }

            await knex.raw(`DROP INDEX IF EXISTS ${rowHashIndexName}`);
            await knex.raw(`DROP INDEX IF EXISTS ${rowHashUniqueName}`);
            await knex.schema.alterTable(tableName, (table) => {
                table.unique(['row_hash'], { indexName: `${tableName}_row_hash_unique` });
            });
            logger.info(`[DataSchema] Created UNIQUE index on ${tableName}.row_hash`);
        }
    } catch (error: any) {
        logger.error(`[DataSchema] Failed to ensure UNIQUE index on ${tableName}`, error);
        throw new Error(`Failed to ensure UNIQUE index on ${tableName}.row_hash: ${error.message || error}`);
    }
}

function getSqlType(type: string): string {
    if (type === 'decimal' || type === 'real') {
        return 'REAL';
    }
    if (type === 'integer') {
        return 'INTEGER';
    }
    if (type === 'datetime') {
        return 'DATETIME';
    }
    return 'TEXT';
}

function addNullableExtraColumn(table: Knex.CreateTableBuilder, column: any): void {
    const type = (column.type || 'TEXT').toUpperCase();
    const columnName = assertSafeSqlIdentifier(column.name, '字段名');
    let columnBuilder;

    if (['INTEGER', 'INT'].includes(type) || type.includes('INT')) {
        columnBuilder = table.integer(columnName);
    } else if (['REAL', 'FLOAT', 'DOUBLE', 'DECIMAL'].includes(type)) {
        columnBuilder = table.decimal(columnName, 15, 2);
    } else if (['DATETIME', 'DATE', 'TIMESTAMP'].includes(type)) {
        columnBuilder = table.datetime(columnName);
    } else {
        columnBuilder = table.string(columnName);
    }

    columnBuilder.nullable();
}
