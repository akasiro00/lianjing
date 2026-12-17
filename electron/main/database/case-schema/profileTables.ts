import type { Knex } from 'knex';
import * as logger from '../../utils/logger';

export async function ensureProfileTables(caseKnex: Knex): Promise<void> {
    await ensureProfileEntitiesTable(caseKnex);
    await ensureProfileRelationshipsTable(caseKnex);
    await ensureProfileTimelineTable(caseKnex);
    await ensureProfileDataLinksTable(caseKnex);
    await ensurePersonalInfoTable(caseKnex);
}

async function ensureProfileEntitiesTable(caseKnex: Knex): Promise<void> {
    const entitiesExists = await caseKnex.schema.hasTable('profile_entities');
    if (!entitiesExists) {
        await caseKnex.schema.createTable('profile_entities', (table) => {
            table.increments('id').primary();
            table.string('entity_type').defaultTo('person');
            table.string('id_card').index();
            table.string('credit_code').index();
            table.string('name').index();
            table.string('gender');
            table.string('birth_date');
            table.string('ethnic');
            table.string('province');
            table.string('photo_path');
            table.text('phones');
            table.text('accounts');
            table.text('companies');
            table.text('vehicles');
            table.text('properties');
            table.text('passports');
            table.text('driver_license');
            table.text('addresses');
            table.text('extra_data');
            table.string('source_table');
            table.integer('source_id');
            table.integer('risk_score').defaultTo(0);
            table.text('tags');
            table.timestamp('created_at').defaultTo(caseKnex.fn.now());
            table.timestamp('updated_at').defaultTo(caseKnex.fn.now());
        });
        return;
    }

    const columns = await caseKnex('profile_entities').columnInfo();
    await caseKnex.schema.alterTable('profile_entities', (table) => {
        if (!columns.id_card) table.string('id_card').index();
        if (!columns.credit_code) table.string('credit_code').index();
        if (!columns.entity_type) table.string('entity_type').defaultTo('person');
        if (!columns.phones) table.text('phones');
        if (!columns.accounts) table.text('accounts');
        if (!columns.companies) table.text('companies');
        if (!columns.vehicles) table.text('vehicles');
        if (!columns.properties) table.text('properties');
        if (!columns.passports) table.text('passports');
        if (!columns.driver_license) table.text('driver_license');
        if (!columns.addresses) table.text('addresses');
        if (!columns.source_table) table.string('source_table');
        if (!columns.source_id) table.integer('source_id');
        if (!columns.gender) table.string('gender');
        if (!columns.birth_date) table.string('birth_date');
        if (!columns.ethnic) table.string('ethnic');
        if (!columns.province) table.string('province');
        if (!columns.photo_path) table.string('photo_path');
        if (!columns.extra_data) table.text('extra_data');
        if (!columns.created_at) table.timestamp('created_at').defaultTo(caseKnex.fn.now());
        if (!columns.updated_at) table.timestamp('updated_at').defaultTo(caseKnex.fn.now());
    });
}

async function ensureProfileRelationshipsTable(caseKnex: Knex): Promise<void> {
    const relationsExists = await caseKnex.schema.hasTable('profile_relationships');
    if (!relationsExists) {
        await caseKnex.schema.createTable('profile_relationships', (table) => {
            table.increments('id').primary();
            table.string('source_identifier').index();
            table.string('target_name');
            table.string('target_identifier').index();
            table.integer('source_profile_id').index();
            table.integer('target_profile_id').index();
            table.string('relation_type');
            table.integer('weight').defaultTo(0);
            table.text('details');
            table.unique(['source_identifier', 'target_identifier', 'relation_type']);
            table.timestamps(true, true);
        });
        return;
    }

    const columns = await caseKnex('profile_relationships').columnInfo();
    await caseKnex.schema.alterTable('profile_relationships', (table) => {
        if (!columns.source_profile_id) table.integer('source_profile_id').index();
        if (!columns.target_profile_id) table.integer('target_profile_id').index();
        if (!columns.target_name) table.string('target_name');
        if (!columns.details) table.text('details');
    });
}

async function ensureProfileTimelineTable(caseKnex: Knex): Promise<void> {
    const timelineExists = await caseKnex.schema.hasTable('profile_timeline');
    if (!timelineExists) {
        await createProfileTimelineTable(caseKnex);
        return;
    }

    const columns = await caseKnex('profile_timeline').columnInfo();
    await caseKnex.schema.alterTable('profile_timeline', (table) => {
        if (!columns.event_summary) table.string('event_summary');
        if (!columns.location) table.string('location');
        if (!columns.details) table.json('details');
    });

    if (!columns.id) {
        logger.info('[DB] Migrating profile_timeline to add ID column...');
        await caseKnex.raw(`ALTER TABLE profile_timeline RENAME TO profile_timeline_old`);

        try {
            await caseKnex.raw(`DROP INDEX IF EXISTS profile_timeline_identifier_index`);
            await caseKnex.raw(`DROP INDEX IF EXISTS profile_timeline_event_time_index`);
        } catch (error) {
            logger.warn('[DB] Failed to drop old indexes during migration', error);
        }

        await createProfileTimelineTable(caseKnex);
        await caseKnex.raw(`
            INSERT INTO profile_timeline (identifier, event_time, event_type, event_summary, location, source_table, source_id, details)
            SELECT identifier, event_time, event_type, event_summary, location, source_table, source_id, details FROM profile_timeline_old
        `);
        await caseKnex.raw(`DROP TABLE profile_timeline_old`);
    }
}

async function createProfileTimelineTable(caseKnex: Knex): Promise<void> {
    await caseKnex.schema.createTable('profile_timeline', (table) => {
        table.increments('id').primary();
        table.string('identifier').index();
        table.datetime('event_time').index();
        table.string('event_type');
        table.string('event_summary');
        table.string('location');
        table.string('source_table');
        table.integer('source_id');
        table.json('details');
    });
}

async function ensureProfileDataLinksTable(caseKnex: Knex): Promise<void> {
    const linksExists = await caseKnex.schema.hasTable('profile_data_links');
    if (!linksExists) {
        await caseKnex.schema.createTable('profile_data_links', (table) => {
            table.increments('id').primary();
            table.integer('profile_id').notNullable().index();
            table.string('source_table').notNullable();
            table.integer('source_id').notNullable();
            table.string('role');
            table.timestamp('linked_at').defaultTo(caseKnex.fn.now());
            table.unique(['profile_id', 'source_table', 'source_id', 'role']);
        });
        return;
    }

    const columns = await caseKnex('profile_data_links').columnInfo();
    if (!columns.role) {
        await caseKnex.schema.alterTable('profile_data_links', (table) => {
            table.string('role');
        });
    }
}

async function ensurePersonalInfoTable(caseKnex: Knex): Promise<void> {
    const personalInfoExists = await caseKnex.schema.hasTable('personal_info');
    if (personalInfoExists) {
        return;
    }

    await caseKnex.schema.createTable('personal_info', (table) => {
        table.increments('id').primary();
        table.string('name').index();
        table.string('id_card').index();
        table.string('gender');
        table.string('birth_date');
        table.string('ethnic');
        table.string('address');
        table.string('phone');
        table.string('workplace');
        table.string('position');
        table.string('education');
        table.string('political_status');
        table.string('marital_status');
        table.string('occupation');
        table.string('province');
        table.string('native_place');
        table.string('other_address');
        table.string('blood_type');
        table.string('former_name');
        table.string('alias');
        table.string('height');
        table.string('appearance');
        table.string('military_status');
        table.string('zodiac');
        table.string('chinese_zodiac');
        table.string('behavior_tags');
        table.text('extra_data');
        table.string('row_hash');
        table.timestamp('created_at').defaultTo(caseKnex.fn.now());
    });
}
