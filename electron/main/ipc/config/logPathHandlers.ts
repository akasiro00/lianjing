import { app, ipcMain } from 'electron';
import fs from 'fs-extra';
import path from 'path';
import { handleIpc } from '../../utils/ipcHelper';
import * as logger from '../../utils/logger';
import { assertAuthorizedPath } from '../fileHandlers/fileAuthorization';
import { assertWritableDirectory, getConfiguredPath, saveConfiguredPath } from './systemPathUtils';

function getDefaultLogPath(): string {
    return path.join(app.getPath('userData'), 'logs');
}

export function registerLogPathConfigHandlers(): void {
    ipcMain.handle('config:get-log-path', handleIpc(async () => {
        return await getConfiguredPath('log_path', getDefaultLogPath());
    }));

    ipcMain.handle('config:set-log-path', handleIpc(async (event, newPath) => {
        await assertWritableDirectory(newPath);
        await saveConfiguredPath('log_path', newPath);
        logger.info('Log path updated', { newPath });
        logger.setLogPath(newPath);
        return { success: true, path: newPath, requiresRestart: false };
    }));

    ipcMain.handle('config:get-log-content', handleIpc(async () => {
        const logDir = await getConfiguredPath('log_path', getDefaultLogPath());
        const logPath = path.join(logDir, 'app.log');
        const content = await fs.readFile(logPath, 'utf8');
        const lines = content.split('\n');

        return {
            content: lines.slice(-1000).join('\n'),
            path: logPath
        };
    }));

    ipcMain.handle('config:export-logs', handleIpc(async (event, targetPath) => {
        await logger.exportLogs(assertAuthorizedPath(targetPath, 'write'));
        return { success: true };
    }));
}
