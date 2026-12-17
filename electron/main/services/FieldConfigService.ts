import fs from 'fs-extra';
import { watch } from 'fs';
import path from 'path';
import { injectable } from 'inversify';
import * as logger from '../utils/logger';

const getApp = () => {
    try {
        const electron = require('electron');
        return electron.app;
    } catch (e) {
        return null;
    }
};

@injectable()
export default class FieldConfigService {
    private _fieldConfigCache: any = null;
    private _watchers: Map<string, any> = new Map();

    private get FIELD_CONFIG_PATH() {
        const sApp = getApp();
        const userDataPath = sApp ? sApp.getPath('userData') : process.cwd();
        return path.join(userDataPath, 'FieldConfig.json');
    }

    private get SYSTEM_FIELD_CONFIG_PATH() {
        const sApp = getApp();
        if (sApp && sApp.isPackaged) {
            return path.resolve(__dirname, '../../common/FieldConfig.json');
        } else {
            return path.join(process.cwd(), 'electron/common/FieldConfig.json');
        }
    }

    public async initFieldConfig(): Promise<void> {
        const userPath = this.FIELD_CONFIG_PATH;
        const systemPath = this.SYSTEM_FIELD_CONFIG_PATH;

        try {
            try {
                await fs.access(userPath);
            } catch {
                logger.info(`[FieldConfig] FieldConfig not found in User Data (${userPath}). Copying from System (${systemPath}).`);
                await fs.copyFile(systemPath, userPath);
            }
        } catch (e) {
            logger.error('[FieldConfig] Failed to init FieldConfig', e);
        }

        this.watchConfig(this.FIELD_CONFIG_PATH);
    }

    public async getFieldConfig(): Promise<any> {
        await this.initFieldConfig();

        if (this._fieldConfigCache) return this._fieldConfigCache;

        try {
            let systemConfig = { iconMap: {}, fieldDict: {} };
            try {
                const sysContent = await fs.readFile(this.SYSTEM_FIELD_CONFIG_PATH, 'utf-8');
                systemConfig = JSON.parse(sysContent);
            } catch (e) {
                logger.error('[FieldConfig] Failed to read System FieldConfig', e);
            }

            let userConfig = { iconMap: {}, fieldDict: {} };
            try {
                if (await fs.pathExists(this.FIELD_CONFIG_PATH)) {
                    const userContent = await fs.readFile(this.FIELD_CONFIG_PATH, 'utf-8');
                    userConfig = JSON.parse(userContent);
                }
            } catch (e: any) {
                logger.error('[FieldConfig] Failed to read User FieldConfig', e);
                if (e instanceof SyntaxError) {
                    const backupPath = this.FIELD_CONFIG_PATH + '.corrupt.' + Date.now();
                    logger.warn(`[FieldConfig] FieldConfig is corrupt. Backing up to ${backupPath} and resetting.`);
                    try {
                        await fs.copy(this.FIELD_CONFIG_PATH, backupPath);
                        await fs.remove(this.FIELD_CONFIG_PATH);
                    } catch (backupError) {
                        logger.error('[FieldConfig] Failed to backup corrupt config', backupError);
                    }
                }
            }

            const mergedConfig = {
                iconMap: {} as any,
                fieldDict: {} as any
            };

            const systemIconMap = (systemConfig.iconMap || {}) as Record<string, string>;
            const userIconMap = (userConfig.iconMap || {}) as Record<string, string>;

            Object.keys(systemIconMap).forEach(key => {
                mergedConfig.iconMap[key] = {
                    value: userIconMap[key] || systemIconMap[key],
                    isSystem: true
                };
            });
            Object.keys(userIconMap).forEach(key => {
                if (!mergedConfig.iconMap[key]) {
                    mergedConfig.iconMap[key] = {
                        value: userIconMap[key],
                        isSystem: false
                    };
                }
            });

            const systemFieldDict = (systemConfig.fieldDict || {}) as Record<string, string>;
            const userFieldDict = (userConfig.fieldDict || {}) as Record<string, string>;

            Object.keys(systemFieldDict).forEach(key => {
                mergedConfig.fieldDict[key] = {
                    value: userFieldDict[key] || systemFieldDict[key],
                    isSystem: true
                };
            });
            Object.keys(userFieldDict).forEach(key => {
                if (!mergedConfig.fieldDict[key]) {
                    mergedConfig.fieldDict[key] = {
                        value: userFieldDict[key],
                        isSystem: false
                    };
                }
            });

            const simpleConfig = {
                iconMap: {} as Record<string, string>,
                fieldDict: {} as Record<string, string>,
                systemKeys: {
                    iconMap: [] as string[],
                    fieldDict: [] as string[]
                }
            };

            Object.entries(mergedConfig.iconMap).forEach(([key, info]: [string, any]) => {
                simpleConfig.iconMap[key] = info.value;
                if (info.isSystem) simpleConfig.systemKeys.iconMap.push(key);
            });
            Object.entries(mergedConfig.fieldDict).forEach(([key, info]: [string, any]) => {
                simpleConfig.fieldDict[key] = info.value;
                if (info.isSystem) simpleConfig.systemKeys.fieldDict.push(key);
            });

            this._fieldConfigCache = simpleConfig;
            return this._fieldConfigCache;

        } catch (error) {
            logger.error('[FieldConfig] Failed to read FieldConfig', error);
            return { iconMap: {}, fieldDict: {} };
        }
    }

    public async saveFieldConfig(config: any): Promise<boolean> {
        try {
            let systemConfig = { iconMap: {}, fieldDict: {} };
            try {
                const sysContent = await fs.readFile(this.SYSTEM_FIELD_CONFIG_PATH, 'utf-8');
                systemConfig = JSON.parse(sysContent);
            } catch (e) { }

            const sysIconMap = (systemConfig.iconMap || {}) as Record<string, string>;
            const sysFieldDict = (systemConfig.fieldDict || {}) as Record<string, string>;

            Object.entries(sysIconMap).forEach(([key, val]) => {
                if (config.iconMap[key] === undefined) {
                    logger.warn(`[FieldConfig] Security: Restoring missing system key '${key}' in iconMap`);
                    config.iconMap[key] = val;
                }
            });
            Object.entries(sysFieldDict).forEach(([key, val]) => {
                if (config.fieldDict[key] === undefined) {
                    logger.warn(`[FieldConfig] Security: Restoring missing system key '${key}' in fieldDict`);
                    config.fieldDict[key] = val;
                }
            });

            const cleanConfig = { ...config };
            delete cleanConfig.systemKeys;

            await fs.writeFile(this.FIELD_CONFIG_PATH, JSON.stringify(cleanConfig, null, 4), 'utf-8');

            this._fieldConfigCache = null;

            return true;
        } catch (error) {
            logger.error('[FieldConfig] Failed to save FieldConfig', error);
            throw error;
        }
    }

    public async resetFieldConfig(): Promise<boolean> {
        try {
            const systemPath = this.SYSTEM_FIELD_CONFIG_PATH;
            const userPath = this.FIELD_CONFIG_PATH;

            logger.info(`[FieldConfig] Resetting FieldConfig from ${systemPath} to ${userPath}`);
            await fs.copyFile(systemPath, userPath);

            this._fieldConfigCache = null;

            return true;
        } catch (error) {
            logger.error('[FieldConfig] Failed to reset FieldConfig', error);
            throw error;
        }
    }

    private watchConfig(filePath: string) {
        if (this._watchers.has(filePath)) return;

        try {
            logger.info(`[FieldConfig] Starting watch on field config: ${filePath}`);
            const watcher = watch(filePath, (eventType) => {
                if (eventType === 'change') {
                    logger.info(`[FieldConfig] field config changed. Clearing cache and notifying renderers.`);
                    this._fieldConfigCache = null;

                    const sApp = getApp();
                    if (sApp) {
                        try {
                            const { BrowserWindow } = require('electron');
                            BrowserWindow.getAllWindows().forEach((win: any) => {
                                win.webContents.send('config:changed', { type: 'field' });
                            });
                        } catch (e) { }
                    }
                }
            });
            this._watchers.set(filePath, watcher);
        } catch (error) {
            logger.error(`[FieldConfig] Failed to watch field config`, error);
        }
    }
}
