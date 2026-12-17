/**
 * @file documentPasswordHandlers.ts
 * @description 全局文档密码管理 IPC 处理程序
 */

import { ipcMain } from 'electron';
import {
    DocumentPasswordService,
    type DocumentPasswordInput,
} from '../../services/DocumentPasswordService';
import * as logger from '../../utils/logger';

export function registerDocumentPasswordConfigHandlers(): void {
    ipcMain.handle('config:list-document-passwords', async () => {
        try {
            const data = await DocumentPasswordService.list();
            return { success: true, data };
        } catch (error: any) {
            logger.error('[IPC] Failed to list document passwords', { error: error?.message });
            return { success: false, error: error?.message || '获取密码列表失败', data: [] };
        }
    });

    ipcMain.handle('config:create-document-password', async (_event, payload: DocumentPasswordInput) => {
        try {
            const data = await DocumentPasswordService.create(payload);
            return { success: true, data };
        } catch (error: any) {
            logger.warn('[IPC] Failed to create document password', { error: error?.message });
            return { success: false, error: error?.message || '新增密码失败' };
        }
    });

    ipcMain.handle(
        'config:update-document-password',
        async (_event, payload: { id: number; name: string; password: string }) => {
            try {
                const data = await DocumentPasswordService.update(Number(payload?.id), {
                    name: payload?.name,
                    password: payload?.password,
                });
                return { success: true, data };
            } catch (error: any) {
                logger.warn('[IPC] Failed to update document password', { error: error?.message });
                return { success: false, error: error?.message || '更新密码失败' };
            }
        },
    );

    ipcMain.handle('config:delete-document-password', async (_event, id: number) => {
        try {
            const removed = await DocumentPasswordService.remove(Number(id));
            return { success: removed, error: removed ? undefined : '未找到对应的密码记录' };
        } catch (error: any) {
            logger.error('[IPC] Failed to delete document password', { error: error?.message });
            return { success: false, error: error?.message || '删除密码失败' };
        }
    });
}
