import { ipcMain } from 'electron';
import { getMainKnex } from '../../database/knex';
import { handleIpc } from '../../utils/ipcHelper';

export function registerCaseQueryHandlers(): void {

    /**
     * 获取所有案件
     */
    ipcMain.handle('get-cases', handleIpc(async (event, filter = {}) => {
        const knex = getMainKnex();
        let query = knex('cases').select('*');

        if (filter) {
            if (filter.caseNumber) {
                query = query.where('case_number', 'like', `%${filter.caseNumber}%`);
            }
            if (filter.caseName) {
                query = query.where('case_name', 'like', `%${filter.caseName}%`);
            }
            if (filter.startDate) {
                query = query.where('case_start_time', '>=', filter.startDate);
            }
            if (filter.endDate) {
                query = query.where('case_start_time', '<=', `${filter.endDate} 23:59:59`);
            }
        }

        const cases = await query.orderBy('created_time', 'desc');
        return cases;
    }));

    ipcMain.handle('get-case-by-id', handleIpc(async (event, caseId) => {
        const knex = getMainKnex();
        const caseInfo = await knex('cases')
            .select('*')
            .where('id', caseId)
            .first();

        if (!caseInfo) {
            throw new Error('Case not found');
        }

        return caseInfo;
    }));
}