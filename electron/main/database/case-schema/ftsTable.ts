import type { Knex } from 'knex';
import * as logger from '../../utils/logger';

export async function ensureFtsDataIndex(caseKnex: Knex): Promise<void> {
    try {
        const ftsTable = await caseKnex.raw("SELECT sql FROM sqlite_master WHERE type='table' AND name='fts_data_index'");
        let shouldCreate = false;

        if (ftsTable.length === 0) {
            shouldCreate = true;
        } else {
            const sql = ftsTable[0].sql || '';
            if (!sql.includes("tokenize='trigram'")) {
                logger.info('[DB] Upgrading FTS5 table to use trigram tokenizer...');
                await caseKnex.raw("DROP TABLE IF EXISTS fts_data_index");
                shouldCreate = true;
            }
        }

        if (shouldCreate) {
            await caseKnex.raw(`
                CREATE VIRTUAL TABLE fts_data_index USING fts5(
                    content,
                    title,
                    original_table UNINDEXED,
                    original_id UNINDEXED,
                    data_type UNINDEXED,
                    tokenize='trigram'
                )
            `);
            logger.info('[DB] Created/Updated fts_data_index virtual table with trigram');
        }
    } catch (error: any) {
        logger.warn('[DB] Failed to create FTS5 table (trigram might not be supported):', { error: error.message });
    }
}
