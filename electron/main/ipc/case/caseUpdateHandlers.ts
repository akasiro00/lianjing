import { ipcMain } from 'electron';
import { getMainKnex } from '../../database/knex';
import { handleIpc } from '../../utils/ipcHelper';

export function registerCaseUpdateHandlers(): void {
    ipcMain.handle('update-case', handleIpc(async (event, caseData) => {
        const knex = getMainKnex();
        const updateData: any = {};

        if (caseData.hasOwnProperty('closed_status') && !caseData.case_name) {
            updateData.closed_status = caseData.closed_status;
        } else if (caseData.hasOwnProperty('password') && !caseData.case_name) {
            updateData.password = caseData.password;
        } else {
            updateData.case_name = caseData.case_name;
            updateData.case_status = caseData.case_status;
            updateData.description = caseData.description || null;
            if (caseData.hasOwnProperty('case_start_time')) {
                updateData.case_start_time = caseData.case_start_time;
            }
        }

        const changes = await knex('cases')
            .where('id', caseData.id)
            .update(updateData);

        return { changes };
    }));
}
