/**
 * @file PluginExportService.ts
 * @description 插件导出服务，用于将插件文件导出到指定目录
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import fs from 'fs-extra';
import path from 'path';
import { app, dialog } from 'electron';
import * as logger from '../utils/logger';
import {
    assertSafePluginId,
    isWithinUserPluginDirectory,
} from './plugin/pluginFileOps';

import { injectable } from 'inversify';

@injectable()
export class PluginExportService {
    /**
     * 将所有插件文件 (js, json, md) 导出到目标目录
     */
    static async exportPlugin(pluginId: string): Promise<{ success: boolean; message: string }> {
        try {
            const safePluginId = assertSafePluginId(pluginId);
            // 定位插件目录
            const userDataPath = app.getPath('userData');
            const userPluginsRoot = path.join(userDataPath, 'plugins');
            const userPluginsPath = path.join(userPluginsRoot, safePluginId);

            if (!isWithinUserPluginDirectory(userPluginsPath, userPluginsRoot)) {
                throw new Error('安全警告：插件路径不在用户插件目录下');
            }

            let sourceDir = userPluginsPath;
            if (!fs.existsSync(sourceDir)) {
                // 尝试检查它是否在 repo 目录中 (开发模式)
                // 这在 dev/prod 中有点棘手。目前假设在 userData plugins 目录。
                // 如果那里不存在，则需要正确的路径查找逻辑。
                // 假设标准插件管理器将它们放在 userData/plugins 中
                logger.warn(`[PluginExport] Plugin directory not found at ${sourceDir}`);

                // 回退：检查它是否是源代码树中的示例插件之一 (开发环境助手)
                // 在生产环境中，所有活动插件都应位于 userData 中
                const devExamplePath = path.join(process.cwd(), 'plugin_examples', safePluginId);
                if (fs.existsSync(devExamplePath)) {
                    sourceDir = devExamplePath;
                } else {
                    return { success: false, message: '未找到算法文件' };
                }
            }

            // 选择目标目录
            const result = (await dialog.showOpenDialog({
                title: '选择导出文件夹',
                properties: ['openDirectory', 'createDirectory']
            })) as any;

            // @ts-ignore
            if (result.canceled || result.filePaths.length === 0) {
                return { success: false, message: '已取消' };
            }

            const exportRoot = result.filePaths[0];
            const targetDir = path.join(exportRoot, safePluginId);
            if (!isWithinUserPluginDirectory(targetDir, exportRoot)) {
                throw new Error('安全警告：导出目标路径不在所选目录下');
            }
            await fs.ensureDir(targetDir);

            // 复制文件
            // .js, .json, .md
            const filesToCopy = ['index.js', 'config.json', 'manifest.json', 'README.md', 'readme.md', 'package.json'];
            let copiedCount = 0;

            for (const file of filesToCopy) {
                const srcFile = path.join(sourceDir, file);
                if (fs.existsSync(srcFile)) {
                    await fs.copy(srcFile, path.join(targetDir, file));
                    copiedCount++;
                }
            }

            if (copiedCount === 0) {
                // 如果缺少特定文件，尝试复制所有文件？
                // 让我们复制文件夹中的所有内容，node_modules 除外
                await fs.copy(sourceDir, targetDir, {
                    filter: (src) => !src.includes('node_modules') && !src.includes('.git')
                });
            }

            return { success: true, message: `成功导出到: ${targetDir}` };

        } catch (error: any) {
            logger.error('[PluginExport] Export failed', error);
            return { success: false, message: `导出失败: ${error.message}` };
        }
    }
}
