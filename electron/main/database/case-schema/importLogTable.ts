import type { Knex } from 'knex';
import * as logger from '../../utils/logger';

export async function ensureImportLogTable(caseKnex: Knex): Promise<void> {
    const logsExists = await caseKnex.schema.hasTable('import_logs');
    if (!logsExists) {
        await caseKnex.schema.createTable('import_logs', (table) => {
            table.increments('id').primary();
            table.integer('case_id');
            table.string('file_name');
            table.string('file_hash');
            table.string('sheet_name');
            table.string('data_type');
            table.string('file_path');
            table.integer('imported_count').defaultTo(0);
            table.string('status').defaultTo('success');
            table.timestamp('import_time').defaultTo(caseKnex.fn.now());
            table.timestamp('created_at').defaultTo(caseKnex.fn.now());
            table.unique(['case_id', 'file_hash', 'sheet_name']);
        });
        return;
    }

    const columns = await caseKnex('import_logs').columnInfo();
    if (!columns.status) {
        await caseKnex.schema.alterTable('import_logs', (table) => {
            table.string('status').defaultTo('success');
        });
    }
    if (!columns.imported_count) {
        await caseKnex.schema.alterTable('import_logs', (table) => {
            table.integer('imported_count').defaultTo(0);
        });
    }
    if (!columns.file_path) {
        await caseKnex.schema.alterTable('import_logs', (table) => {
            table.string('file_path');
        });
    }
    if (!columns.created_at) {
        await caseKnex.schema.alterTable('import_logs', (table) => {
            table.timestamp('created_at').defaultTo(caseKnex.fn.now());
        });
    }
    if (!columns.sheet_name) {
        await caseKnex.schema.alterTable('import_logs', (table) => {
            table.string('sheet_name');
        });
        try {
            await caseKnex.schema.alterTable('import_logs', (table) => {
                table.dropUnique(['case_id', 'file_hash']);
                table.unique(['case_id', 'file_hash', 'sheet_name']);
            });
        } catch (error) {
            logger.warn('[DB] Failed to update unique constraint on import_logs', error);
        }
    }
}
