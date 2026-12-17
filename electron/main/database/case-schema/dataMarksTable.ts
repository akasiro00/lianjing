import type { Knex } from 'knex';

export async function ensureDataMarksTable(caseKnex: Knex): Promise<void> {
    const marksExists = await caseKnex.schema.hasTable('data_marks');
    if (!marksExists) {
        await caseKnex.schema.createTable('data_marks', (table) => {
            table.increments('id').primary();
            table.string('target_table').notNullable().index();
            table.string('target_id').notNullable().index();
            table.string('mark_style').notNullable();
            table.text('comment');
            table.timestamp('created_at').defaultTo(caseKnex.fn.now());
            table.unique(['target_table', 'target_id']);
        });
        return;
    }

    await caseKnex('data_marks').columnInfo();
}
