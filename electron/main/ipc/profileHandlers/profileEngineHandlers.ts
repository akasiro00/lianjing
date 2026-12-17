import { ipcMain } from 'electron';
import { getCaseDatabaseInfo } from '../../database/knex';
import ProfileEngine from '../../services/ProfileEngine';
import * as logger from '../../utils/logger';
import { handleIpc } from '../../utils/ipcHelper';
import { sendProgress } from '../../utils/progressHelper';

export function registerProfileEngineHandlers(): void {
    ipcMain.handle('profile:build', handleIpc(async (event, caseId) => {
        const { dbPath } = await getCaseDatabaseInfo(caseId);

        return await ProfileEngine.buildProfileCache(caseId, dbPath, (msg, pct) => {
            sendProgress(event.sender, msg, pct);
        });
    }));

    ipcMain.handle('profile:get-entities', handleIpc(async (event, caseId) => {
        const { dbPath } = await getCaseDatabaseInfo(caseId);
        return await ProfileEngine.getEntities(caseId, dbPath);
    }));

    ipcMain.handle('profile:get-graph', handleIpc(async (event, caseId) => {
        const { dbPath } = await getCaseDatabaseInfo(caseId);
        return await ProfileEngine.getGraphData(caseId, dbPath);
    }));

    ipcMain.handle('profile:get-timeline', handleIpc(async (event, { caseId, profileId }) => {
        logger.debug(`[IPC] profile:get-timeline called`, { caseId, profileId });
        const { dbPath } = await getCaseDatabaseInfo(caseId);
        return await ProfileEngine.getTimeline(caseId, dbPath, profileId);
    }));
}
