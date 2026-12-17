import { ipcMain } from 'electron';
import { getCaseDatabaseInfo } from '../../database/knex';
import { handleIpc } from '../../utils/ipcHelper';

export function registerDataImportLogHandlers(): void {
    ipcMain.handle('data:get-import-log', handleIpc(async (event, { caseId, id }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        const value = String(id ?? '').trim();
        if (!value) {
            return { success: true, data: null };
        }

        const query = caseKnex('import_logs');
        const numericId = Number(value);
        if (Number.isFinite(numericId) && String(numericId) === value) {
            query.where('id', numericId).orWhere('file_hash', value);
        } else {
            query.where('file_hash', value).orWhere('file_name', value).orWhere('file_path', value);
        }

        const row = await query.first();
        return { success: true, data: row || null };
    }));

    ipcMain.handle('clear-import-log', handleIpc(async (event, { caseId, fileHash }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);

        await caseKnex('import_logs')
            .where({ file_hash: fileHash })
            .delete();

        return { success: true, message: '清除成功' };
    }));
}
