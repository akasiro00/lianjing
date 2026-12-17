/**
 * @file favorite.ts
 * @description Data favorite IPC handlers.
 */

import { ipcMain } from 'electron';
import FavoriteService from '../services/FavoriteService';

export function registerFavoriteHandlers() {
    ipcMain.handle('favorite:check', async (_event, request) => {
        return await FavoriteService.checkDuplicates(request);
    });

    ipcMain.handle('favorite:add-batch', async (_event, request) => {
        return await FavoriteService.addFavorites(request);
    });

    ipcMain.handle('favorite:get-map', async (_event, { caseId, targetTable, targetIds }) => {
        return await FavoriteService.getFavoriteMap(caseId, targetTable, targetIds);
    });

    ipcMain.handle('favorite:list', async (_event, request) => {
        return await FavoriteService.listFavorites(request);
    });

    ipcMain.handle('favorite:update-comment', async (_event, request) => {
        return await FavoriteService.updateComment(request);
    });

    ipcMain.handle('favorite:remove', async (_event, request) => {
        return await FavoriteService.removeFavorites(request);
    });
}
