import type { Knex } from 'knex';

export async function ensureDataFavoritesTable(caseKnex: Knex): Promise<void> {
    const exists = await caseKnex.schema.hasTable('data_favorites');
    if (!exists) {
        await caseKnex.schema.createTable('data_favorites', (table) => {
            table.increments('id').primary();
            table.string('target_table').notNullable().index();
            table.string('target_id').notNullable().index();
            table.text('comment');
            table.text('snapshot_json');
            table.timestamp('created_at').defaultTo(caseKnex.fn.now());
            table.timestamp('updated_at').defaultTo(caseKnex.fn.now());
            table.unique(['target_table', 'target_id']);
        });
        return;
    }

    const columns = await caseKnex('data_favorites').columnInfo();
    if (!columns.updated_at) {
        await caseKnex.schema.alterTable('data_favorites', (table) => {
            table.timestamp('updated_at').defaultTo(caseKnex.fn.now());
        });
    }
    if (!columns.snapshot_json) {
        await caseKnex.schema.alterTable('data_favorites', (table) => {
            table.text('snapshot_json');
        });
    }
}
