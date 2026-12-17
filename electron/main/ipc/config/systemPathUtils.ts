import fs from 'fs-extra';
import { getMainKnex } from '../../database/knex';

export async function getConfiguredPath(key: string, defaultPath: string): Promise<string> {
    const knex = getMainKnex();
    const config = await knex('global_configs').where('key', key).first();
    return config?.value || defaultPath;
}

export async function saveConfiguredPath(key: string, value: string): Promise<void> {
    const knex = getMainKnex();
    const existing = await knex('global_configs').where('key', key).first();

    if (existing) {
        await knex('global_configs')
            .where('key', key)
            .update({
                value,
                updated_at: knex.fn.now()
            });
        return;
    }

    await knex('global_configs').insert({
        key,
        value
    });
}

export async function assertWritableDirectory(targetPath: string): Promise<void> {
    try {
        await fs.access(targetPath);
        await fs.access(targetPath, fs.constants.W_OK);
    } catch (err) {
        throw new Error(`路径无效或无写入权限: ${targetPath}`);
    }
}
