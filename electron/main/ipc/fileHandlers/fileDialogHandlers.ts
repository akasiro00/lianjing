import { ipcMain, dialog } from 'electron';
import { authorizeDirectory, authorizeFile, authorizeFiles } from './fileAuthorization';

export function registerFileDialogHandlers(): void {
    ipcMain.handle('select-export-path', async () => {
        const result: any = await dialog.showOpenDialog({
            properties: ['openDirectory', 'createDirectory']
        });
        const selectedPath = result.canceled ? null : result.filePaths[0];
        authorizeDirectory(selectedPath);
        return selectedPath;
    });

    ipcMain.handle('select-import-file', async (event, options: any = {}) => {
        const result: any = await dialog.showOpenDialog({
            title: options.title || '选择文件 (支持多选)',
            properties: ['openFile', 'multiSelections'],
            filters: options.filters || []
        });
        authorizeFiles(result.filePaths);
        return result;
    });

    ipcMain.handle('select-save-file', async (event, options: any = {}) => {
        const result: any = await dialog.showSaveDialog({
            title: options.title || '保存文件',
            defaultPath: options.defaultPath,
            filters: options.filters || []
        });
        const selectedPath = result.canceled ? null : result.filePath;
        authorizeFile(selectedPath);
        return selectedPath;
    });

    ipcMain.handle('select-directory', async (event, options: any = {}) => {
        const result: any = await dialog.showOpenDialog({
            title: options.title || '选择文件夹',
            properties: ['openDirectory', 'createDirectory']
        });
        const selectedPath = result.canceled ? null : result.filePaths[0];
        authorizeDirectory(selectedPath);
        return selectedPath;
    });
}
