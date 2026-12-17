import { ipcMain } from 'electron';
import { getCaseDatabaseInfo } from '../../database/knex';
import { container } from '../../di/container';
import { TYPES } from '../../di/types';
import { handleIpc } from '../../utils/ipcHelper';
import * as logger from '../../utils/logger';

export function registerDataIndexHandlers(): void {
    ipcMain.handle('rebuild-fts-index', handleIpc(async (event, { caseId, dataType }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        const schema = container.get<any>(TYPES.DataSchema);
        const tableName = await schema.getTableName(dataType);

        logger.info(`[IPC:rebuild-fts-index] Manual rebuild triggered for ${dataType} (${tableName})`);

        await schema.dropFtsTriggers(caseKnex, tableName);
        await schema.rebuildTableFtsIndex(caseKnex, tableName, dataType);
        await schema.ensureFtsTriggers(caseKnex, tableName, dataType);

        return { success: true, message: '索引重建完成' };
    }));
}
