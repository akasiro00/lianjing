import { ipcMain } from 'electron';
import { getCaseDatabaseInfo } from '../../database/knex';
import { handleIpc } from '../../utils/ipcHelper';

export function registerDataProfileGraphHandlers(): void {
    ipcMain.handle('get-profile-graph', handleIpc(async (event, { caseId, profileId }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        const { default: ProfileService } = await import('../../services/ProfileService');

        const data = await ProfileService.getGraphData(caseKnex, profileId);
        return { success: true, data };
    }));
}
