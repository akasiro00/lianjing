import { app } from 'electron';
import path from 'path';
import fs from 'fs/promises';
import type { Knex } from 'knex';
import * as logger from '../../utils/logger';

export function formatCaseDateStamp(date: Date = new Date()): string {
    return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
}

export function formatSqlDateTime(date: Date = new Date()): string {
    return date.toISOString().slice(0, 19).replace('T', ' ');
}

export async function getConfiguredStorageRoot(knex: Knex, logScope: string): Promise<string> {
    let storageRoot = app.getPath('userData');

    try {
        const config = await knex('global_configs').where('key', 'storage_path').first();
        if (config?.value) {
            storageRoot = config.value;
            logger.info(`[${logScope}] Using configured storage path`, { storageRoot });
        }
    } catch (err) {
        logger.error(`[${logScope}] Failed to read storage config`, { error: err });
    }

    return storageRoot;
}

export async function ensureCasesDirectory(knex: Knex, logScope: string): Promise<string> {
    const storageRoot = await getConfiguredStorageRoot(knex, logScope);
    const casesDir = path.join(storageRoot, 'cases');
    await fs.mkdir(casesDir, { recursive: true });
    return casesDir;
}

export async function generateDailyCaseNumber(
    knex: Knex,
    date: Date = new Date(),
    sequenceOffset = 0
): Promise<string> {
    const timestamp = formatCaseDateStamp(date);
    const result = await knex('cases')
        .where('case_number', 'like', `AJ${timestamp}%`)
        .count('* as count')
        .first();

    const countVal = result ? Number((result as any).count) : 0;
    const sequenceNum = String(countVal + 1 + sequenceOffset).padStart(3, '0');
    return `AJ${timestamp}${sequenceNum}`;
}

export async function resolveCaseDatabasePath(dbPath: string, knex: Knex, logScope: string): Promise<string> {
    if (path.isAbsolute(dbPath)) {
        return dbPath;
    }

    const storageRoot = await getConfiguredStorageRoot(knex, logScope);
    return path.join(storageRoot, 'cases', path.basename(dbPath));
}
