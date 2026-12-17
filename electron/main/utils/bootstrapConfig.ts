/**
 * @file bootstrapConfig.ts
 * @description 启动配置工具，用于读取和保存应用程序的基础配置（如数据存储路径）
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import fs from 'fs';
import path from 'path';

const CONFIG_FILENAME = 'sjfx-config.json';

/**
 * 从存储根目录读取启动配置
 * 用于查找 cases.db 的自定义位置
 */
export function getBootstrapConfig(storageRoot: string): any {
    try {
        const configPath = path.join(storageRoot, CONFIG_FILENAME);
        if (fs.existsSync(configPath)) {
            const content = fs.readFileSync(configPath, 'utf8');
            return JSON.parse(content);
        }
    } catch (error) {
        console.error('读取启动配置失败:', error);
    }
    return {};
}

/**
 * 保存启动配置
 */
export function saveBootstrapConfig(storageRoot: string, config: any): void {
    const configPath = path.join(storageRoot, CONFIG_FILENAME);
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
}
