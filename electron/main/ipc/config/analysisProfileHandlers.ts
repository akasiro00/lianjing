import { ipcMain } from 'electron';
import { getMainKnex } from '../../database/knex';
import { handleIpc } from '../../utils/ipcHelper';

export function registerAnalysisProfileConfigHandlers(): void {
    const knex = getMainKnex();

    ipcMain.handle('config:save-profile', handleIpc(async (event, { name, configs, description }) => {
        const existing = await knex('analyzer_profiles').where('name', name).first();

        if (existing) {
            await knex('analyzer_profiles')
                .where('name', name)
                .update({
                    configs: JSON.stringify(configs),
                    description,
                    updated_at: knex.fn.now()
                });
            return { success: true, id: existing.id };
        }

        const [id] = await knex('analyzer_profiles').insert({
            name,
            configs: JSON.stringify(configs),
            description
        });
        return { success: true, id };
    }));

    ipcMain.handle('config:get-profiles', handleIpc(async () => {
        const rows = await knex('analyzer_profiles').orderBy('updated_at', 'desc');
        return rows.map(row => ({
            ...row,
            configs: JSON.parse(row.configs)
        }));
    }));
}
