import { ipcMain } from 'electron';
import { getCaseDatabaseInfo } from '../../database/knex';
import { handleIpc } from '../../utils/ipcHelper';
import { assertAuthorizedPath } from '../fileHandlers/fileAuthorization';

// 写盘路径必须来自文件对话框（select-save-file），渲染进程不能任意指定
export function registerDataExportHandlers(): void {
    ipcMain.handle('data:export-all', handleIpc(async (event, options) => {
        const { caseId } = options;
        const filePath = assertAuthorizedPath(options?.filePath, 'write');
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        const { DataExportService } = await import('../../services/DataExportService');

        return await DataExportService.exportData(caseKnex, { ...options, filePath });
    }));

    ipcMain.handle('data:export-array', handleIpc(async (event, options) => {
        const { data, columns } = options;
        const filePath = assertAuthorizedPath(options?.filePath, 'write');
        const { DataExportService } = await import('../../services/DataExportService');
        return await DataExportService.exportArrayToExcel(data, columns, filePath, options?.masked === true);
    }));
}
