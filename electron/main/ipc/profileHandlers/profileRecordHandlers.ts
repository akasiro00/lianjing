import { ipcMain } from 'electron';
import { ensureCaseTables, getCaseDatabaseInfo } from '../../database/knex';
import ProfileService from '../../services/ProfileService';
import { handleIpc } from '../../utils/ipcHelper';
import { validateIpc } from '../../utils/validationMiddleware';
import { ProfileCreatePayloadSchema } from '../../../common/schemas';
import { getContainer, getTypes } from '../../di/lazyContainer';
import { DataConfigService } from '../../services/DataConfigService';

export function registerProfileRecordHandlers(): void {
    ipcMain.handle('profile.create', handleIpc(validateIpc(ProfileCreatePayloadSchema, async (event, { caseId, data }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        const config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
        await ensureCaseTables(caseKnex, config);

        const profileId = await ProfileService.createOrUpdateProfile(caseKnex, data);
        return { success: true, profileId };
    })));

    ipcMain.handle('profile.get', handleIpc(async (event, { caseId, profileId }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        const profile = await ProfileService.getProfile(caseKnex, profileId);
        return { success: true, data: profile };
    }));

    ipcMain.handle('profile.search', handleIpc(async (event, { caseId, query, options }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        return await ProfileService.searchProfiles(caseKnex, query, options);
    }));

    ipcMain.handle('profile.findByIdCard', handleIpc(async (event, { caseId, idCard }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        const profile = await ProfileService.findByIdCard(caseKnex, idCard);
        return { success: true, data: profile };
    }));

    ipcMain.handle('profile.list', handleIpc(async (event, { caseId, page = 1, pageSize = 20, entityType, query = '' }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        return await ProfileService.searchProfiles(caseKnex, query, {
            entity_type: entityType,
            page,
            pageSize
        });
    }));

    ipcMain.handle('profile:unlink-attribute', handleIpc(async (event, { caseId, profileId, field, value }) => {
        const { knex: caseKnex } = await getCaseDatabaseInfo(caseId);
        return await ProfileService.unlinkAttribute(caseKnex, profileId, field, value);
    }));
}
