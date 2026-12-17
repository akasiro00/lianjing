/**
 * @file mark.ts
 * @description 标记相关的 IPC 处理器注册
 */

import { ipcMain } from 'electron';
import MarkService from '../services/MarkService';

export function registerMarkHandlers() {

    ipcMain.handle('mark:add', async (event, { caseId, targetTable, targetId, style, comment }) => {
        return await MarkService.addMark(caseId, targetTable, targetId, style, comment);
    });

    ipcMain.handle('mark:remove', async (event, { caseId, targetTable, targetId }) => {
        return await MarkService.removeMark(caseId, targetTable, targetId);
    });

    ipcMain.handle('mark:get-map', async (event, { caseId, targetTable, targetIds }) => {
        return await MarkService.getMarks(caseId, targetTable, targetIds);
    });
}
