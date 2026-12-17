import { app, ipcMain } from 'electron';
import path from 'path';
import { getMainKnex } from '../../database/knex';
import { handleIpc } from '../../utils/ipcHelper';
import * as logger from '../../utils/logger';
import { assertWritableDirectory, saveConfiguredPath } from './systemPathUtils';

export function registerStoragePathConfigHandlers(): void {
    ipcMain.handle('config:get-storage-path', handleIpc(async () => {
        const knex = getMainKnex();
        logger.info('Handling config:get-storage-path');

        if (!knex) {
            logger.error('Knex instance is null/undefined in handler');
            throw new Error('Database not initialized');
        }

        try {
            logger.info('Knex Status:', {
                isFunction: typeof knex === 'function',
                hasClient: !!(knex as any).client,
                hasClientConfig: !!((knex as any).client && (knex as any).client.config),
                clientType: (knex as any).client ? (knex as any).client.driverName : 'N/A'
            });
        } catch (inspectError) {
            logger.error('Failed to inspect knex:', inspectError);
        }

        logger.info('Querying global_configs...');
        const config = await knex('global_configs').where('key', 'storage_path').first();
        logger.info('Query result:', config);

        if (config) return config.value;
        return path.join(app.getPath('userData'), 'cases');
    }));

    ipcMain.handle('config:set-storage-path', handleIpc(async (event, newPath) => {
        await assertWritableDirectory(newPath);
        await saveConfiguredPath('storage_path', newPath);
        logger.info('Storage path updated', { newPath });
        return { success: true, path: newPath };
    }));
}
