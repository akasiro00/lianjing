/**
 * @file DataConfigService.ts
 * @description Data config service facade for lifecycle, persistence, and public API.
 */

import fs from 'fs-extra';
import { watch } from 'fs';
import { BrowserWindow } from 'electron';
import { injectable } from 'inversify';
import * as logger from '../utils/logger';
import {
    ACTIVE_CONFIG_PATH,
    SYSTEM_CONFIG_PATH,
    USER_CONFIG_PATH,
    getElectronApp,
    safeApp,
} from './data-config/dataConfigPaths';
import { smartMergeDataConfig } from './data-config/dataConfigMerge';
import { assertSafeDataConfigObject, assertSafeDataTypeConfig } from './data-schema/sqlIdentifier';
@injectable()
export class DataConfigService {
    private _cache: any = null;
    private _initialized: boolean = false;
    private _watchers: Map<string, any> = new Map();

    /**
     * 初始化 DataConfig
     * 生产环境：确保用户配置存在并与系统配置合并。
     */
    async initialize(): Promise<void> {
        if (this._initialized) return;

        logger.info(`[DataConfig] Initializing... Mode: ${(safeApp && safeApp.isPackaged) ? 'Production' : 'Development'}`);
        logger.info(`[DataConfig] System Path: ${SYSTEM_CONFIG_PATH}`);
        logger.info(`[DataConfig] Active Path: ${ACTIVE_CONFIG_PATH}`);

        if (safeApp && safeApp.isPackaged) {
            try {
                // 1. 读取系统配置 (新版本)
                const systemConfigStr = await fs.readFile(SYSTEM_CONFIG_PATH, 'utf-8');
                const systemConfig = JSON.parse(systemConfigStr);

                // 2. 检查用户配置是否存在
                let userConfigStr: string | null = null;
                try {
                    userConfigStr = await fs.readFile(USER_CONFIG_PATH, 'utf-8');
                } catch (e) {
                    // 用户配置不存在
                }

                if (!userConfigStr) {
                    // 情况 A: 首次运行 - 将系统配置复制到用户数据
                    logger.info('[DataConfig] First run detected. Copying default config to User Data.');
                    await this.writeToPath(USER_CONFIG_PATH, systemConfig);
                } else {
                    // 情况 B: 升级 - 智能合并
                    logger.info('[DataConfig] User config found. Checking for updates...');
                    const userConfig = JSON.parse(userConfigStr);
                    const mergedConfig = smartMergeDataConfig(userConfig, systemConfig);

                    // 始终写回以确保保存新字段/类型
                    await this.writeToPath(USER_CONFIG_PATH, mergedConfig);
                }
            } catch (error) {
                logger.error('[DataConfig] Initialization failed', { error });
                // 回退：如果初始化失败，我们可能会崩溃或尝试在内存中使用系统配置
                // 目前，抛出错误使其可见
                throw error;
            }
        }

        this._initialized = true;

        // 开始监听活动配置文件的变化
        this.watchConfig(ACTIVE_CONFIG_PATH);
    }

    async getSystemConfigObject(): Promise<any> {
        try {
            const content = await fs.readFile(SYSTEM_CONFIG_PATH, 'utf-8');
            return JSON.parse(content);
        } catch (error) {
            logger.error('Failed to read System DataConfig', { error, path: SYSTEM_CONFIG_PATH });
            return {};
        }
    }

    async readConfig(forceReload: boolean = false): Promise<any> {
        if (!this._initialized) {
            await this.initialize();
        }

        if (this._cache && !forceReload) {
            return this._cache;
        }
        try {
            const data = await fs.readFile(ACTIVE_CONFIG_PATH, 'utf-8');
            this._cache = JSON.parse(data);
            return this._cache;
        } catch (error) {
            logger.error('Failed to read DataConfig', { error, path: ACTIVE_CONFIG_PATH });
            throw error;
        }
    }

    async getDataConfig(): Promise<any> {
        return this.readConfig();
    }

    async reloadConfig(): Promise<any> {
        return this.readConfig(true);
    }

    private async writeToPath(filePath: string, config: any): Promise<void> {
        await fs.writeFile(filePath, JSON.stringify(config, null, 4), 'utf-8');
    }

    async writeConfig(config: any): Promise<boolean> {
        try {
            await this.writeToPath(ACTIVE_CONFIG_PATH, config);
            this._cache = config; // 更新缓存
            return true;
        } catch (error) {
            logger.error('Failed to write DataConfig', { error, path: ACTIVE_CONFIG_PATH });
            throw error;
        }
    }

    /**
     * 获取当前活动的配置文件的绝对路径
     */
    getActiveConfigPath(): string {
        return ACTIVE_CONFIG_PATH;
    }

    async saveDataType(key: string, typeDef: any): Promise<boolean> {
        try {
            assertSafeDataTypeConfig(key, typeDef);

            const config = await this.readConfig();
            config[key] = typeDef;
            await this.writeConfig(config);
            return true;
        } catch (error) {
            logger.error(`Failed to save data type ${key}`, { error });
            throw error;
        }
    }

    async deleteDataType(key: string): Promise<boolean> {
        try {
            const config = await this.readConfig();
            if (config[key]) {
                delete config[key];
                await this.writeConfig(config);
                return true;
            }
            return false;
        } catch (error) {
            logger.error(`Failed to delete data type ${key}`, { error });
            throw error;
        }
    }

    /**
     * 导入数据配置 (合并)
     */
    async importDataConfig(sourceValue: any): Promise<{ success: boolean; message: string; changes: number }> {
        try {
            // sourceValue 可以是文件路径(string) 或 已解析的JSON对象
            let newConfig: any = {};
            if (typeof sourceValue === 'string') {
                const content = await fs.readFile(sourceValue, 'utf-8');
                newConfig = JSON.parse(content);
            } else {
                newConfig = sourceValue;
            }

            if (!newConfig || typeof newConfig !== 'object') {
                return { success: false, message: '无效的配置文件格式', changes: 0 };
            }
            assertSafeDataConfigObject(newConfig);

            const currentConfig = await this.readConfig();

            // 执行智能合并: 将导入的视为"System/New"来源，但允许覆盖现有吗？
            // 策略：
            // - 如果 Key 不存在：直接添加 (Import)
            // - 如果 Key 存在：
            //   - 结构 (fields) 合并：添加新字段
            //   - 属性 (display_name, icon) 更新

            let changes = 0;

            for (const key of Object.keys(newConfig)) {
                if (key === 'systemKeys' || key === 'iconMap' || key === 'fieldDict') continue; // Skip meta or other files

                const newType = newConfig[key];
                if (!newType || !newType.table) continue;
                assertSafeDataTypeConfig(key, newType);

                if (!currentConfig[key]) {
                    // New Type
                    currentConfig[key] = newType;
                    changes++;
                    logger.info(`[DataConfig] Imported new type: ${key}`);
                } else {
                    // Existing Type - Merge
                    const existingType = currentConfig[key];
                    let typeChanged = false;

                    // Update high-level props if changed
                    if (newType.display_name && newType.display_name !== existingType.display_name) {
                        existingType.display_name = newType.display_name;
                        typeChanged = true;
                    }
                    if (newType.icon && newType.icon !== existingType.icon) {
                        existingType.icon = newType.icon;
                        typeChanged = true;
                    }

                    // Merge Fields
                    if (newType.fields && Array.isArray(newType.fields)) {
                        if (!existingType.fields) existingType.fields = [];
                        const existingFieldsMap = new Map(existingType.fields.map((f: any) => [f.key, f]));

                        for (const newField of newType.fields) {
                            if (!existingFieldsMap.has(newField.key)) {
                                existingType.fields.push(newField);
                                typeChanged = true;
                            } else {
                                // Update existing field props? Maybe safer to skip to preserve user settings?
                                // Let's update type/label if they seem newer/better?
                                // For import, usually we want to "apply" the imported config.
                                const existingField = existingFieldsMap.get(newField.key);
                                if (existingField) {
                                    Object.assign(existingField, newField); // Full update
                                    typeChanged = true;
                                }
                            }
                        }
                    }

                    if (typeChanged) {
                        changes++;
                        logger.info(`[DataConfig] Updated existing type: ${key}`);
                    }
                }
            }

            if (changes > 0) {
                await this.writeConfig(currentConfig);
                return { success: true, message: `成功导入 ${changes} 个配置项`, changes };
            } else {
                return { success: true, message: '配置已是最新，无变更', changes: 0 };
            }

        } catch (error: any) {
            logger.error('[DataConfig] Import failed', error);
            return { success: false, message: `导入失败: ${error.message}`, changes: 0 };
        }
    }

    // --- 全局配置 (基于数据库) ---


    /**
     * Watch a config file for changes
     */
    private watchConfig(filePath: string) {
        if (this._watchers.has(filePath)) return;

        try {
            logger.info(`[DataConfig] Starting watch on data config: ${filePath}`);
            const watcher = watch(filePath, (eventType) => {
                if (eventType === 'change') {
                    logger.info(`[DataConfig] data config changed. Clearing cache and notifying renderers.`);

                    // 清除缓存
                    this._cache = null;

                    // 通知所有窗口
                    const sApp = getElectronApp();
                    if (sApp) {
                        try {
                            BrowserWindow.getAllWindows().forEach(win => {
                                win.webContents.send('config:changed', { type: 'data' });
                            });
                        } catch (e) { }
                    }
                }
            });
            this._watchers.set(filePath, watcher);
        } catch (error) {
            logger.error(`[DataConfig] Failed to watch data config`, error);
        }
    }

}

export const dataConfigService = new DataConfigService();

export default dataConfigService;
