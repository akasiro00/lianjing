import type { Knex } from 'knex';
import * as logger from '../../utils/logger';
import { assertSafeSqlIdentifier, isSafeSqlIdentifier, quoteSqlIdentifier, sqlStringLiteral } from './sqlIdentifier';

const NON_INDEXED_COLUMNS = ['id', 'row_hash', 'extra_data', 'created_at', 'updated_at'];

async function getFtsColumns(knex: Knex, tableName: string): Promise<string[]> {
    tableName = assertSafeSqlIdentifier(tableName, '数据表名');
    const tableInfo = await knex.raw(`PRAGMA table_info(${quoteSqlIdentifier(tableName, '数据表名')})`);
    return tableInfo
        .filter((column: any) => isSafeSqlIdentifier(column.name) && !NON_INDEXED_COLUMNS.includes(column.name))
        .map((column: any) => column.name);
}

export async function ensureFtsTriggers(knex: Knex, tableName: string, dataType: string): Promise<void> {
    tableName = assertSafeSqlIdentifier(tableName, '数据表名');
    dataType = assertSafeSqlIdentifier(dataType, '数据类型 key');
    const tableSql = quoteSqlIdentifier(tableName, '数据表名');
    const tableLiteral = sqlStringLiteral(tableName);
    const dataTypeLiteral = sqlStringLiteral(dataType);

    try {
        const ftsExists = await knex.raw("SELECT name FROM sqlite_master WHERE type='table' AND name='fts_data_index'");
        if (ftsExists.length === 0) {
            return;
        }

        const columns = await getFtsColumns(knex, tableName);
        if (columns.length === 0) {
            return;
        }

        const concatColumns = columns.map((column: string) => `coalesce(new.${quoteSqlIdentifier(column, '字段名')}, '')`).join(" || ' ' || ");
        const insertTriggerName = `trig_fts_insert_${tableName}`;
        const deleteTriggerName = `trig_fts_delete_${tableName}`;
        const updateTriggerName = `trig_fts_update_${tableName}`;
        const insertTriggerSql = quoteSqlIdentifier(insertTriggerName, '触发器名');
        const deleteTriggerSql = quoteSqlIdentifier(deleteTriggerName, '触发器名');
        const updateTriggerSql = quoteSqlIdentifier(updateTriggerName, '触发器名');

        await knex.raw(`DROP TRIGGER IF EXISTS ${insertTriggerSql}`);
        await knex.raw(`
            CREATE TRIGGER ${insertTriggerSql} AFTER INSERT ON ${tableSql}
            BEGIN
                INSERT INTO fts_data_index (rowid, content, title, original_table, original_id, data_type)
                VALUES (NULL, ${concatColumns}, 'Data Record', ${tableLiteral}, new.id, ${dataTypeLiteral});
            END
        `);

        await knex.raw(`DROP TRIGGER IF EXISTS ${deleteTriggerSql}`);
        await knex.raw(`
            CREATE TRIGGER ${deleteTriggerSql} AFTER DELETE ON ${tableSql}
            BEGIN
                DELETE FROM fts_data_index WHERE original_table = ${tableLiteral} AND original_id = old.id;
            END
        `);

        await knex.raw(`DROP TRIGGER IF EXISTS ${updateTriggerSql}`);
        await knex.raw(`
            CREATE TRIGGER ${updateTriggerSql} AFTER UPDATE ON ${tableSql}
            BEGIN
                DELETE FROM fts_data_index WHERE original_table = ${tableLiteral} AND original_id = old.id;
                INSERT INTO fts_data_index (rowid, content, title, original_table, original_id, data_type)
                VALUES (NULL, ${concatColumns}, 'Data Record', ${tableLiteral}, new.id, ${dataTypeLiteral});
            END
        `);

        logger.info(`[DataSchema] FTS Triggers updated for ${tableName}`);
    } catch (error: any) {
        logger.warn(`[DataSchema] Failed to create FTS triggers for ${tableName}`, error);
    }
}

export async function dropFtsTriggers(knex: Knex, tableName: string): Promise<void> {
    tableName = assertSafeSqlIdentifier(tableName, '数据表名');

    try {
        await knex.raw(`DROP TRIGGER IF EXISTS ${quoteSqlIdentifier(`trig_fts_insert_${tableName}`, '触发器名')}`);
        await knex.raw(`DROP TRIGGER IF EXISTS ${quoteSqlIdentifier(`trig_fts_delete_${tableName}`, '触发器名')}`);
        await knex.raw(`DROP TRIGGER IF EXISTS ${quoteSqlIdentifier(`trig_fts_update_${tableName}`, '触发器名')}`);
        logger.info(`[DataSchema] FTS Triggers dropped for ${tableName}`);
    } catch (error: any) {
        logger.warn(`[DataSchema] Failed to drop triggers for ${tableName}`, error);
    }
}

export async function rebuildTableFtsIndex(knex: Knex, tableName: string, dataType: string): Promise<void> {
    tableName = assertSafeSqlIdentifier(tableName, '数据表名');
    dataType = assertSafeSqlIdentifier(dataType, '数据类型 key');
    const tableSql = quoteSqlIdentifier(tableName, '数据表名');
    const tableLiteral = sqlStringLiteral(tableName);
    const dataTypeLiteral = sqlStringLiteral(dataType);

    try {
        logger.info(`[DataSchema] Rebuilding FTS Index for table: ${tableName}`);

        await knex('fts_data_index').where('original_table', tableName).delete();

        const columns = await getFtsColumns(knex, tableName);
        if (columns.length === 0) {
            return;
        }

        const concatColumns = columns.map((column: string) => `coalesce(${quoteSqlIdentifier(column, '字段名')}, '')`).join(" || ' ' || ");
        await knex.raw(`
            INSERT INTO fts_data_index (rowid, content, title, original_table, original_id, data_type)
            SELECT NULL, ${concatColumns}, ${sqlStringLiteral(`${dataType} Record`)}, ${tableLiteral}, id, ${dataTypeLiteral}
            FROM ${tableSql}
        `);

        logger.info(`[DataSchema] Bulk FTS Rebuild completed for ${tableName}`);
    } catch (error: any) {
        logger.error(`[DataSchema] Failed to bulk rebuild index for ${tableName}`, error);
    }
}
