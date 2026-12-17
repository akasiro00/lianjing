import type { Knex } from 'knex';
import * as logger from '../../utils/logger';

export async function ensureAnalysisTables(caseKnex: Knex): Promise<void> {
    await ensureAnalysisReportsTable(caseKnex);
    await ensureAnalysisResultsTable(caseKnex);
}

async function ensureAnalysisReportsTable(caseKnex: Knex): Promise<void> {
    const reportsExists = await caseKnex.schema.hasTable('analysis_reports');
    if (!reportsExists) {
        await caseKnex.schema.createTable('analysis_reports', (table) => {
            table.increments('id').primary();
            table.string('algorithm_id').notNullable().index();
            table.string('algorithm_name');
            table.string('subject_id').index();
            table.string('subject_name');
            table.json('parameters');
            table.integer('result_count').defaultTo(0);
            table.string('status').defaultTo('completed');
            table.timestamp('created_at').defaultTo(caseKnex.fn.now());
        });
        return;
    }

    try {
        const hasSubjectId = await caseKnex.schema.hasColumn('analysis_reports', 'subject_id');
        if (!hasSubjectId) {
            await caseKnex.schema.alterTable('analysis_reports', (table) => {
                table.string('subject_id').index();
            });
            logger.info('[DB] Migrated analysis_reports: added subject_id column');
        }
    } catch (error: any) {
        if (!error.message.includes('duplicate column')) {
            logger.warn('[DB] Migration warning for analysis_reports subject_id:', error);
        }
    }
}

async function ensureAnalysisResultsTable(caseKnex: Knex): Promise<void> {
    const resultsExists = await caseKnex.schema.hasTable('analysis_results');
    if (!resultsExists) {
        await caseKnex.schema.createTable('analysis_results', (table) => {
            table.increments('id').primary();
            table.integer('report_id').index().notNullable()
                .references('id').inTable('analysis_reports').onDelete('CASCADE');
            table.json('content').notNullable();
            table.float('indexed_score');
            table.float('indexed_amount');
        });
        return;
    }

    const columns = await caseKnex('analysis_results').columnInfo();
    await caseKnex.schema.alterTable('analysis_results', (table) => {
        if (!columns.indexed_score) table.float('indexed_score').index();
        if (!columns.indexed_amount) table.float('indexed_amount').index();
    });
}
