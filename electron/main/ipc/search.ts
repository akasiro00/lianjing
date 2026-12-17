/**
 * @file search.ts
 * @description 全局搜索 IPC 处理器，处理全局搜索和索引重建请求。
 */

import { ipcMain } from 'electron';
import SearchService from '../services/SearchService';

export function registerSearchHandlers(): void {
    ipcMain.handle('search:global', async (event, { caseId, query, options }) => {
        try {
            const results = await SearchService.search(caseId, query, options);
            return { success: true, data: results };
        } catch (error: any) {
            console.error('Search failed:', error);
            return { success: false, message: error.message };
        }
    });

    ipcMain.handle('search:rebuild', async (event, caseId) => {
        try {
            return await SearchService.rebuildIndex(caseId);
        } catch (error: any) {
            console.error('Rebuild index failed:', error);
            return { success: false, message: error.message };
        }
    });
}
