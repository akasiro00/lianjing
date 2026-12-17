/**
 * @file PluginManager.ts
 * @description 插件管理门面，负责注册表编排与对外 API，具体加载/文件/执行职责拆分到 plugin 子模块。
 */

import { injectable } from 'inversify';
import type { IPluginManager, IPlugin } from './interfaces/IPluginManager';
import * as logger from '../utils/logger';
import {
    ensureUserPluginsDirectory,
    resolvePluginPaths,
} from './plugin/pluginPaths';
import { isWithinUserPluginDirectory, removePluginDirectory } from './plugin/pluginFileOps';
import { toPluginList } from './plugin/pluginResult';

@injectable()
export class PluginManager implements IPluginManager {
    public plugins: Map<string, IPlugin>;

    private readonly userPluginsPath: string;

    constructor() {
        const pluginPaths = resolvePluginPaths();

        this.plugins = new Map();
        this.userPluginsPath = pluginPaths.userPluginsPath;

        this.ensureUserPluginsDir();
    }

    ensureUserPluginsDir(): void {
        ensureUserPluginsDirectory(this.userPluginsPath);
    }

    loadAll(): void {
        logger.info('[PluginManager] Legacy directory plugin loading is disabled; use analysis-plugin/v1 packages');
    }

    loadExamplePlugins(): void {
        logger.warn('[PluginManager] Legacy example plugin loading is disabled');
    }

    loadSystemPlugins(): void {
        logger.warn('[PluginManager] Legacy system plugin loading is disabled');
    }

    loadUserPlugins(): void {
        logger.warn('[PluginManager] Legacy user plugin loading is disabled');
    }

    register(plugin: IPlugin, source: string = 'system'): boolean {
        if (!plugin?.id) {
            logger.error('[PluginManager] Invalid plugin: missing id');
            return false;
        }

        const existing = this.plugins.get(plugin.id);
        if (existing) {
            if (existing._source === 'system' && source !== 'system') {
                logger.warn(`[PluginManager] Plugin ${plugin.id} conflicts with a system plugin and was ignored`, { source });
                return false;
            }

            logger.warn(`[PluginManager] Plugin ${plugin.id} already registered. Overwriting with new source: ${source}`);
        }

        if (typeof plugin.run !== 'function' && !plugin._entryPath) {
            logger.error(`[PluginManager] Plugin ${plugin.id} missing run() method`);
            return false;
        }

        this.plugins.set(plugin.id, {
            ...plugin,
            _source: source,
            registeredAt: new Date(),
        });

        logger.info(`[PluginManager] Registered ${source} plugin: ${plugin.name}`, { id: plugin.id });
        return true;
    }

    loadFromDirectory(dirPath: string, source: string = 'user', isExample: boolean = false): boolean {
        logger.warn('[PluginManager] Blocked legacy directory plugin load', { dirPath, source, isExample });
        return false;
    }

    async importPlugin(sourcePath: string): Promise<{ success: boolean; message: string }> {
        logger.warn('[PluginManager] Blocked legacy directory plugin import', { sourcePath });
        return {
            success: false,
            message: '旧版目录算法已停用，请导入 analysis-plugin/v1 单 JSON 算法包',
        };
    }

    getAll(): any[] {
        return toPluginList(this.plugins.values());
    }

    get(id: string): IPlugin | undefined {
        return this.plugins.get(id);
    }

    async execute(pluginId: string, params: any, context: any): Promise<any> {
        void params;
        void context;
        throw new Error(`Legacy plugin execution is disabled: ${pluginId}`);
    }

    async deletePlugin(pluginId: string): Promise<{ success: boolean; message: string }> {
        try {
            const plugin = this.plugins.get(pluginId);
            if (!plugin) {
                return { success: false, message: '插件不存在' };
            }

            if (plugin._source !== 'user') {
                return { success: false, message: '无法删除系统内置插件' };
            }

            if (!plugin._dir) {
                return { success: false, message: '无法定位插件目录' };
            }

            if (!isWithinUserPluginDirectory(plugin._dir, this.userPluginsPath)) {
                return { success: false, message: '安全警告：插件路径不在用户插件目录下' };
            }

            await removePluginDirectory(plugin._dir);
            this.plugins.delete(pluginId);
            logger.info(`[PluginManager] Deleted plugin ${pluginId}`);

            return { success: true, message: '插件已删除' };
        } catch (error: any) {
            logger.error('[PluginManager] Failed to delete plugin', { pluginId, error });
            return { success: false, message: `删除失败: ${error.message}` };
        }
    }

    abortExecution(executionId: string): boolean {
        logger.debug('[PluginManager] Ignored abort for disabled legacy execution', { executionId });
        return false;
    }

}

export default PluginManager;
