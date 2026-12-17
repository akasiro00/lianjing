/**
 * @file schema-case.ts
 * @description Case database schema facade. Table-family details live in case-schema modules.
 */

import type { Knex } from 'knex';
import * as logger from '../utils/logger';
import { ensureAnalysisTables } from './case-schema/analysisTables';
import { ensureConfiguredDataTables } from './case-schema/configuredDataTables';
import { ensureDataFavoritesTable } from './case-schema/dataFavoritesTable';
import { ensureDataMarksTable } from './case-schema/dataMarksTable';
import { ensureFtsDataIndex } from './case-schema/ftsTable';
import { ensureImportLogTable } from './case-schema/importLogTable';
import { ensureProfileTables } from './case-schema/profileTables';
import { ensureCaseIndexes } from './migrations/indexes';

export async function ensureCaseTables(caseKnex: Knex, config?: any): Promise<void> {
    logger.info('[DB] ensureCaseTables called - verifying schema...');

    await ensureImportLogTable(caseKnex);
    await ensureProfileTables(caseKnex);
    await ensureConfiguredDataTables(caseKnex, config);
    await ensureFtsDataIndex(caseKnex);
    await ensureCaseIndexes(caseKnex);
    await ensureAnalysisTables(caseKnex);
    await ensureDataMarksTable(caseKnex);
    await ensureDataFavoritesTable(caseKnex);
}
