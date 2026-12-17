import { ipcMain } from 'electron';
import { getCaseDatabaseInfo } from '../../database/knex';
import { DataService } from '../../services/DataService';
import { handleIpc } from '../../utils/ipcHelper';

export function registerDataDeleteHandlers(): void {
    ipcMain.handle('delete-case-data', handleIpc(async (event, { caseId, dataType, ids }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        const tableName = await DataService.getTableName(dataType);

        const deleted = await caseKnex(tableName)
            .whereIn('id', ids)
            .delete();

        return { success: true, deletedCount: deleted };
    }));
}
