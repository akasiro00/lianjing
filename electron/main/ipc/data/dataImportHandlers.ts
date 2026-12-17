import { ipcMain } from 'electron';
import { ImportDataSchema } from '../../../common/schemas';
import { container } from '../../di/container';
import { TYPES } from '../../di/types';
import { ensureCaseTables, getCaseDatabaseInfo } from '../../database/knex';
import { DataConfigService } from '../../services/DataConfigService';
import { DataImporter } from '../../services/DataImporter';
import { DataService } from '../../services/DataService';
import { handleIpc } from '../../utils/ipcHelper';
import * as logger from '../../utils/logger';
import { validateIpc } from '../../utils/validationMiddleware';

const getSensitiveFields = (typeConfig: any) => {
    return typeConfig?.fields
        ?.filter((field: any) => field.sensitive)
        .map((field: any) => field.key) || [];
};

const sendImportProgress = (event: any, progress: any) => {
    if (event.sender) {
        event.sender.send('data-import-progress', progress);
    }
};

export function registerDataImportHandlers(): void {
    ipcMain.handle('import-data-to-database', handleIpc(validateIpc(ImportDataSchema, async (event, options) => {
        const { dataType, caseId, data: providedData, sourceFile, mapping, sheetName } = options;
        logger.info('[IPC:import-data] Received options:', {
            dataType,
            caseId,
            sourceFile,
            sheetName,
            hasMapping: !!mapping,
            hasData: !!providedData
        });

        if (sourceFile && mapping && !providedData) {
            const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
            const config = await container.get<DataConfigService>(TYPES.DataConfigService).getDataConfig();
            await ensureCaseTables(caseKnex, config);

            const sensitiveFields = getSensitiveFields(config[dataType]);
            if (sensitiveFields.length > 0) {
                logger.info(`[IPC:import-data] Identified sensitive fields for encryption: ${sensitiveFields.join(', ')}`);
            } else {
                logger.info(`[IPC:import-data] No sensitive fields configured for ${dataType}`);
            }

            logger.info('[IPC:import-data] Delegating import to DataImporter', {
                sourceFile,
                overwrite: options.overwrite,
                forceImport: options.forceImport
            });

            const result = await DataImporter.importFromFile(caseKnex, {
                ...options,
                sensitiveFields,
                data: providedData ?? undefined,
                onProgress: (progress: any) => sendImportProgress(event, progress)
            });

            if (result.success) {
                logger.info('[IPC:import-data] Import successful. Entity Resolution skipped (Manual Trigger required).');
            }

            return result;
        }

        if (providedData) {
            const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
            const config = await container.get<DataConfigService>(TYPES.DataConfigService).getDataConfig();
            await ensureCaseTables(caseKnex, config);
            return await DataService.importData(caseKnex, {
                ...options,
                data: providedData ?? undefined,
                onProgress: (progress: any) => sendImportProgress(event, progress)
            });
        }

        return { success: false, message: 'Invalid import parameters' };
    })));

}
