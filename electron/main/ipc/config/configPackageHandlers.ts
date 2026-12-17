import { dialog, ipcMain } from 'electron';
import { ImportExportService } from '../../services/ImportExportService';
import { handleIpc } from '../../utils/ipcHelper';
import { assertAuthorizedPath, authorizeFile } from '../fileHandlers/fileAuthorization';

export function registerConfigPackageHandlers(): void {
    ipcMain.handle('config:export-package', handleIpc(async (event, options) => {
        return await ImportExportService.exportConfig(options);
    }));

    ipcMain.handle('config:select-import-package', handleIpc(async () => {
        const result = await dialog.showOpenDialog({
            title: '导入配置包',
            filters: [{ name: 'Config Package', extensions: ['zip'] }],
            properties: ['openFile']
        }) as any;

        if (result.canceled || result.filePaths.length === 0) return null;
        authorizeFile(result.filePaths[0]);
        return result.filePaths[0];
    }));

    // 读取的配置包路径必须来自上面的选择对话框，渲染进程不能任意指定
    ipcMain.handle('config:inspect-package', handleIpc(async (event, packagePath) => {
        return await ImportExportService.inspectPackage(assertAuthorizedPath(packagePath, 'read'));
    }));

    ipcMain.handle('config:import-package', handleIpc(async (event, packagePath, options) => {
        // 未传路径时由服务自己弹出选择对话框
        const safePath = packagePath ? assertAuthorizedPath(packagePath, 'read') : packagePath;
        const result = await ImportExportService.importConfig(safePath, options);
        if (result.success && options?.importAdapters) {
            event.sender.send('config:changed', { type: 'import-adapter' });
        }
        return result;
    }));
}
