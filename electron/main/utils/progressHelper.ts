/**
 * @file progressHelper.ts
 * @description 进度辅助工具，用于将进度更新安全地发送到渲染进程
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { WebContents } from 'electron';

/**
 * 辅助方法：安全地发送进度更新到渲染进程
 */
export const sendProgress = (webContents: WebContents | undefined, message: string, percent: number) => {
    if (webContents && !webContents.isDestroyed()) {
        try {
            webContents.send('profile:progress', { message, percent });
        } catch (e) {
            // 如果窗口已关闭则忽略
        }
    }
};
