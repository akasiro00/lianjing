import { ipcMain } from 'electron';
import { getMainKnex } from '../../database/knex';
import { handleIpc } from '../../utils/ipcHelper';

export function registerAiTemplateConfigHandlers(): void {
    const knex = getMainKnex();

    ipcMain.handle('ai:save-template', handleIpc(async (event, { sceneKey, template }) => {
        const existing = await knex('ai_prompt_templates').where('scene_key', sceneKey).first();

        if (existing) {
            await knex('ai_prompt_templates')
                .where('scene_key', sceneKey)
                .update({
                    template,
                    updated_at: knex.fn.now()
                });
            return { success: true, id: existing.id };
        }

        const [id] = await knex('ai_prompt_templates').insert({
            scene_key: sceneKey,
            template
        });
        return { success: true, id };
    }));

    ipcMain.handle('ai:get-template', handleIpc(async (event, sceneKey) => {
        return await knex('ai_prompt_templates').where('scene_key', sceneKey).first();
    }));
}
