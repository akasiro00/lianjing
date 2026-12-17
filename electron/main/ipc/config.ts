/**
 * @file config.ts
 * @description Config IPC registration entry.
 */

import { registerAiTemplateConfigHandlers } from './config/aiTemplateHandlers';
import { registerAnalysisProfileConfigHandlers } from './config/analysisProfileHandlers';
import { registerConfigPackageHandlers } from './config/configPackageHandlers';
import { registerDataConfigHandlers } from './config/dataConfigHandlers';
import { registerDocumentPasswordConfigHandlers } from './config/documentPasswordHandlers';
import { registerSystemPathConfigHandlers } from './config/systemPathHandlers';

export function registerConfigHandlers(storageRoot: string): void {
    registerConfigPackageHandlers();
    registerAnalysisProfileConfigHandlers();
    registerAiTemplateConfigHandlers();
    registerSystemPathConfigHandlers();
    registerDataConfigHandlers(storageRoot);
    registerDocumentPasswordConfigHandlers();
}
