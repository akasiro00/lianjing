import fs from 'fs-extra';
import path from 'path';
import * as logger from '../../utils/logger';

export interface PluginPaths {
    userPluginsPath: string;
    systemPluginsPath: string;
}

export interface ExamplePluginPath {
    examplesPath: string;
    isPackaged: boolean;
}

export function getElectronApp(): any | null {
    try {
        const electron = require('electron');
        return electron.app || null;
    } catch {
        return null;
    }
}

export function isElectronAppPackaged(): boolean {
    return Boolean(getElectronApp()?.isPackaged);
}

export function resolvePluginPaths(): PluginPaths {
    const safeApp = getElectronApp();
    const userDataPath = safeApp ? safeApp.getPath('userData') : process.cwd();
    const userPluginsPath = path.join(userDataPath, 'plugins');

    if (safeApp?.isPackaged) {
        const externalPath = path.join(process.resourcesPath, 'plugins/system');
        const internalPath = path.join(__dirname, '../../plugins/system');

        return {
            userPluginsPath,
            systemPluginsPath: fs.existsSync(externalPath) ? externalPath : internalPath,
        };
    }

    return {
        userPluginsPath,
        systemPluginsPath: path.join(__dirname, '../../plugins/system'),
    };
}

export function resolveExamplePluginsPath(): ExamplePluginPath {
    const isPackaged = isElectronAppPackaged();
    return {
        isPackaged,
        examplesPath: isPackaged
            ? path.join(process.resourcesPath, 'plugin_examples')
            : path.join(process.cwd(), 'plugin_examples'),
    };
}

export function ensureUserPluginsDirectory(userPluginsPath: string): void {
    if (fs.existsSync(userPluginsPath)) {
        return;
    }

    try {
        fs.mkdirSync(userPluginsPath, { recursive: true });
    } catch (error) {
        logger.error('[PluginManager] Failed to create user plugins dir', { error });
    }
}

export function listPluginDirectories(rootPath: string): string[] {
    if (!fs.existsSync(rootPath)) {
        return [];
    }

    return fs
        .readdirSync(rootPath)
        .map(item => path.join(rootPath, item))
        .filter(itemPath => {
            try {
                return fs.statSync(itemPath).isDirectory();
            } catch {
                return false;
            }
        });
}
