/**
 * @file data.ts
 * @description Data IPC registration entry.
 */

import { registerDataExportHandlers } from './data/dataExportHandlers';
import { registerDataImportHandlers } from './data/dataImportHandlers';
import { registerDataMappingHandlers } from './data/dataMappingHandlers';
import { registerDataMutationHandlers } from './data/dataMutationHandlers';
import { registerDataQueryHandlers } from './data/dataQueryHandlers';

export function registerDataHandlers(): void {
    registerDataImportHandlers();
    registerDataQueryHandlers();
    registerDataMutationHandlers();
    registerDataMappingHandlers();
    registerDataExportHandlers();
}
