import fs from 'fs-extra';
import path from 'path';

export const DATA_CONFIG_FILENAME = 'DataConfig.json';

export function getElectronApp(): any | null {
    try {
        const electron = require('electron');
        return electron.app;
    } catch {
        return null;
    }
}

export const safeApp = getElectronApp();
export const USER_DATA_PATH = safeApp ? safeApp.getPath('userData') : process.cwd();
export const USER_CONFIG_PATH = path.join(USER_DATA_PATH, DATA_CONFIG_FILENAME);

function pathExistsSync(targetPath: string): boolean {
    const existsSync = (fs as any).existsSync;
    if (typeof existsSync === 'function') {
        return existsSync(targetPath);
    }

    return require('fs').existsSync(targetPath);
}

function resolveSystemConfigPath(): string {
    if (safeApp && safeApp.isPackaged) {
        const externalPath = path.join(process.resourcesPath, 'common', DATA_CONFIG_FILENAME);
        const internalPath = path.join(__dirname, '../../../common', DATA_CONFIG_FILENAME);
        return pathExistsSync(externalPath) ? externalPath : internalPath;
    }

    const defaultPath = path.resolve(__dirname, '../../../common', DATA_CONFIG_FILENAME);
    const devPath = path.join(process.cwd(), 'electron/common', DATA_CONFIG_FILENAME);
    return pathExistsSync(devPath) ? devPath : defaultPath;
}

export const SYSTEM_CONFIG_PATH = resolveSystemConfigPath();
export const ACTIVE_CONFIG_PATH = (safeApp && safeApp.isPackaged) ? USER_CONFIG_PATH : SYSTEM_CONFIG_PATH;