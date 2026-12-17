import { ipcMain } from 'electron';
import { getCaseDatabaseInfo } from '../../database/knex';
import { getContainer, getTypes } from '../../di/lazyContainer';
import { EntityResolutionService } from '../../services/EntityResolutionService';
import { ProfileIntelligenceService } from '../../services/profile/ProfileIntelligenceService';
import { handleIpc } from '../../utils/ipcHelper';

export function registerProfileIntelligenceHandlers(): void {
    ipcMain.handle('profile.extractFromBank', handleIpc(async (event, { caseId }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        const service = getContainer().get<EntityResolutionService>(getTypes().EntityResolutionService);
        const count = await service.extractFromBankTransactions(caseKnex);
        return { success: true, count };
    }));

    ipcMain.handle('profile:find-path', handleIpc(async (event, caseId, startId, endId) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        const { ProfileGraphService } = await import('../../services/analysis/ProfileGraphService');
        return await ProfileGraphService.findPath(caseKnex, startId, endId);
    }));

    ipcMain.handle('profile:merge', handleIpc(async (event, { caseId, targetId, sourceIds }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        return await ProfileIntelligenceService.manualMerge(caseKnex, targetId, sourceIds);
    }));
}
