import { Knex } from 'knex';
import { IProfile } from '../../types';
import * as logger from '../../utils/logger';
import { ProfileMapper } from '../../database/mappers/ProfileMapper';

export class ProfileLinkService {
    static async linkToProfile(knex: Knex, profileId: number, sourceTable: string, sourceId: number | string, role: string = 'owner'): Promise<boolean> {
        try {
            await knex('profile_data_links').insert({
                profile_id: profileId,
                source_table: sourceTable,
                source_id: sourceId,
                role
            });
            return true;
        } catch (err: any) {
            if (err.message && err.message.includes('UNIQUE constraint')) return false;
            throw err;
        }
    }

    static async batchLinkToProfile(knex: Knex, links: { profile_id: number, source_table: string, source_id: string | number, role?: string }[]): Promise<void> {
        if (links.length === 0) return;
        const uniqueLinks = new Map<string, any>();
        links.forEach(l => {
            const key = `${l.profile_id}-${l.source_table}-${l.source_id}`;
            if (!uniqueLinks.has(key)) {
                uniqueLinks.set(key, { ...l, role: l.role || 'owner' });
            }
        });
        const batch = Array.from(uniqueLinks.values());
        const chunkSize = 500;
        for (let i = 0; i < batch.length; i += chunkSize) {
            const chunk = batch.slice(i, i + chunkSize);
            await knex('profile_data_links').insert(chunk).onConflict(['profile_id', 'source_table', 'source_id', 'role']).ignore();
        }
    }

    static async unlinkAttribute(knex: Knex, profileId: number, field: string, value: string): Promise<{ success: boolean; message?: string }> {
        try {
            const profileRow = await knex('profile_entities').where('id', profileId).first();
            if (!profileRow) throw new Error('档案未找到');

            const domain = ProfileMapper.toDomain(profileRow);
            const arrayFields = ['phones', 'accounts', 'addresses', 'vehicles', 'properties', 'companies', 'passports', 'tags'];

            if (arrayFields.includes(field)) {
                let list = domain[field as keyof IProfile];
                if (!Array.isArray(list)) {
                    try {
                        list = JSON.parse(list as any);
                    } catch {
                        list = [];
                    }
                }
                
                if (Array.isArray(list)) {
                    const index = list.indexOf(value);
                    if (index > -1) {
                        list.splice(index, 1);
                        (domain as any)[field] = list;

                        const persistence = ProfileMapper.toPersistence(domain);
                        await knex('profile_entities').where('id', profileId).update({
                            [field]: persistence[field],
                            updated_at: knex.fn.now() as any
                        });

                        // 同时也尝试删除对应的 profile_data_links (如果匹配)
                        // 注意：这可能由于 source_id 格式不同而失败，但至少尝试
                        await knex('profile_data_links')
                            .where('profile_id', profileId)
                            .andWhere('source_id', value)
                            .delete()
                            .catch(() => {});

                        return { success: true };
                    }
                }
            }
            
            return { success: false, message: '字段未找到或值不匹配' };
        } catch (error: any) {
            logger.error('[ProfileService] unlinkAttribute failed:', error);
            return { success: false, message: error.message };
        }
    }
}

export default ProfileLinkService;