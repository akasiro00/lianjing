import { app, ipcMain } from 'electron';
import fs from 'fs-extra';
import path from 'path';
import { getMainKnex } from '../../database/knex';
import { saveBootstrapConfig } from '../../utils/bootstrapConfig';
import { handleIpc } from '../../utils/ipcHelper';
import * as logger from '../../utils/logger';

export function registerMainDatabasePathConfigHandlers(): void {
    ipcMain.handle('config:get-main-db-path', handleIpc(async () => {
        const knex = getMainKnex();
        const client = (knex as any).client;
        if (!client || !client.config) {
            logger.warn('Knex client or config not found');
            return '未知';
        }

        const { connection } = client.config;
        return connection && connection.filename ? connection.filename : '未知';
    }));

    ipcMain.handle('config:set-main-db-path', handleIpc(async (event, newPath) => {
        const knex = getMainKnex();
        const newDbPath = path.join(newPath, 'cases.db');
        const client = (knex as any).client;
        if (!client || !client.config) {
            throw new Error('Database client configuration not found');
        }

        const { connection } = client.config;
        const currentDbPath = connection.filename;

        if (path.resolve(newDbPath) === path.resolve(currentDbPath)) {
            return { success: true, requiresRestart: false };
        }

        const storageRoot = process.env.PORTABLE_EXECUTABLE_DIR
            ? path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'data')
            : app.getPath('userData');

        await fs.ensureDir(storageRoot);
        saveBootstrapConfig(storageRoot, {
            mainDbPath: newDbPath
        });

        return { success: true, requiresRestart: true };
    }));
}
