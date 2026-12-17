import type { Knex } from 'knex';
import * as logger from '../../utils/logger';
import defaultDataConfig from '../../../common/DataConfig.json';
import { ensureProvenanceColumns } from '../../services/processors/rowProvenance';

const RESERVED_DATA_COLUMNS = ['id', 'case_id', 'row_hash', 'extra_data', 'created_at', 'updated_at'];

export async function ensureConfiguredDataTables(caseKnex: Knex, config?: any): Promise<void> {
    const existingTableNames = await loadExistingTableNames(caseKnex);
    await migrateBankTransactionColumns(caseKnex, existingTableNames);

    const dataConfig = config || defaultDataConfig;
    if (!dataConfig) {
        return;
    }

    for (const key of Object.keys(dataConfig)) {
        const typeConfig = dataConfig[key];
        const tableName = typeConfig.table;

        if (tableName && !existingTableNames.has(tableName)) {
            await createConfiguredDataTable(caseKnex, tableName, typeConfig);
        }
    }

    // 银行流水来源列（审查报告 M-9）：只加列，存量数据为空
    try {
        await ensureProvenanceColumns(caseKnex);
    } catch (error) {
        logger.error('[DB] Failed to add bank_transactions provenance columns', error);
    }
}

async function loadExistingTableNames(caseKnex: Knex): Promise<Set<string>> {
    const existingTablesResult = await caseKnex.raw("SELECT name FROM sqlite_master WHERE type='table'");
    return new Set(existingTablesResult.map((row: any) => row.name));
}

async function migrateBankTransactionColumns(caseKnex: Knex, existingTableNames: Set<string>): Promise<void> {
    if (!existingTableNames.has('bank_transactions')) {
        return;
    }

    try {
        const hasFlag = await caseKnex.schema.hasColumn('bank_transactions', 'debit_credit_flag');
        if (hasFlag) {
            return;
        }

        const hasOldType = await caseKnex.schema.hasColumn('bank_transactions', 'transaction_type');
        if (hasOldType) {
            await caseKnex.schema.alterTable('bank_transactions', (table) => {
                table.renameColumn('transaction_type', 'debit_credit_flag');
            });
            logger.info('[DB] Migrated bank_transactions: renamed transaction_type to debit_credit_flag');
        }

        const hasNewType = await caseKnex.schema.hasColumn('bank_transactions', 'transaction_type');
        if (!hasNewType) {
            await caseKnex.schema.alterTable('bank_transactions', (table) => {
                table.string('transaction_type');
            });
            logger.info('[DB] Migrated bank_transactions: added new transaction_type column');
        }
    } catch (error) {
        logger.error('[DB] Failed to migrate bank_transactions schema', error);
    }
}

async function createConfiguredDataTable(caseKnex: Knex, tableName: string, typeConfig: any): Promise<void> {
    await caseKnex.schema.createTable(tableName, (table) => {
        table.increments('id').primary();

        if (typeConfig.fields && Array.isArray(typeConfig.fields)) {
            for (const field of typeConfig.fields) {
                const fieldName = (field.key || '').trim();
                if (RESERVED_DATA_COLUMNS.includes(fieldName.toLowerCase())) {
                    continue;
                }

                addConfiguredField(table, fieldName, field.type);
            }
        }

        table.string('original_file_id').index();
        table.integer('row_index');
        table.timestamp('created_at').defaultTo(caseKnex.fn.now());
    });
}

function addConfiguredField(table: Knex.CreateTableBuilder, fieldName: string, fieldType: string): void {
    switch (fieldType) {
        case 'integer':
            table.integer(fieldName);
            break;
        case 'decimal':
            table.decimal(fieldName, 14, 2);
            break;
        case 'date':
        case 'datetime':
            table.datetime(fieldName);
            break;
        case 'text':
            table.text(fieldName);
            break;
        case 'string':
        default:
            table.string(fieldName);
            break;
    }
}
