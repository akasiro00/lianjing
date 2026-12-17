import { ipcMain } from 'electron';
import { getCaseDatabaseInfo } from '../../database/knex';
import { container } from '../../di/container';
import { TYPES } from '../../di/types';
import { DataConfigService } from '../../services/DataConfigService';
import { DataService } from '../../services/DataService';
import { handleIpc } from '../../utils/ipcHelper';
import * as logger from '../../utils/logger';
import { clearProfiles, dropFtsTriggers, restoreFtsTriggers } from './dataMutationUtils';

export function registerDataClearHandlers(): void {
    ipcMain.handle('clear-all-data', handleIpc(async (event, { caseId, dataType }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        const tableName = await DataService.getTableName(dataType);

        await caseKnex.transaction(async (trx) => {
            await dropFtsTriggers(trx, tableName);
            await trx(tableName).truncate();
            await trx('fts_data_index').where('original_table', tableName).delete();
            await trx('import_logs').where({ data_type: dataType }).delete();
            await restoreFtsTriggers(trx, tableName, dataType);
            await clearProfiles(trx);
        });

        return { success: true, message: '数据已清空，人物档案已重置 (Fast Mode)' };
    }));

    ipcMain.handle('clear-entire-case-data', handleIpc(async (event, { caseId }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);

        await caseKnex.transaction(async (trx) => {
            const config = await container.get<DataConfigService>(TYPES.DataConfigService).getDataConfig();

            for (const key in config) {
                const table = config[key].table;
                const dataType = key;
                if (!table) continue;

                try {
                    await dropFtsTriggers(trx, table);
                    await trx(table).truncate();
                    await restoreFtsTriggers(trx, table, dataType);
                } catch (error) {
                    logger.warn(`Failed to truncate table ${table}`, error);
                }
            }

            await trx('import_logs').delete();
            await trx('fts_data_index').delete();
            await clearProfiles(trx);
        });

        return { success: true, message: '案件所有数据已极速清空' };
    }));
}
