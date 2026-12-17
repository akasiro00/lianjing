import { Knex } from 'knex';
import { IProfile } from '../../types';
import ProfileRepository from '../../repositories/ProfileRepository';
import { ProfileMerger } from '../core/ProfileMerger';
import * as logger from '../../utils/logger';
import { IDCardCleaner } from '../cleaners';
import { ProfileIntelligenceService } from './ProfileIntelligenceService';
import { ProfileMapper } from '../../database/mappers/ProfileMapper';
import { ProfileBatchWriteService } from './ProfileBatchWriteService';
import { ProfileLinkService } from './ProfileLinkService';

export class ProfileWriteService {
    /**
     * 从基准数据创建或更新人物档案
     */
    static async createOrUpdateProfile(knex: Knex, data: Partial<IProfile>, options: any = {}): Promise<number | null> {
        // 1. 数据清洗
        let searchIdCard: string | null = null;
        if (data.entity_type === 'person' && data.id_card) {
            const cleaned = IDCardCleaner.clean(data.id_card);
            if (cleaned) {
                searchIdCard = cleaned;
                data.id_card = cleaned;
            } else if (/^[\dXx]{15,18}$/.test(data.id_card)) {
                searchIdCard = data.id_card.trim().toUpperCase();
            }

            if (searchIdCard) {
                const parsed = IDCardCleaner.parse(searchIdCard);
                if (parsed.valid || parsed.birthYear) {
                    data.gender = data.gender || parsed.gender;
                    data.birth_date = data.birth_date || parsed.birthday;
                    data.province = data.province || parsed.province;
                }
            }
        }

        logger.debug(`[ProfileService] Creating/Updating profile, has ID card: ${Boolean(searchIdCard || data.id_card)}`);

        // 2. 查找匹配
        // 我们直接使用 WeightedMatcher 或通过 IntelligenceService。
        // 由于 IntelligenceService 返回 Domain 对象，而这里我们可能想要访问分数详情或原始 db 实体？
        // IntelligenceService 就可以了。
        const match = await ProfileIntelligenceService.findBestMatch(knex, data);
        const existing = match ? match.profile : undefined;

        // 3. 如果没有匹配则验证
        if (!existing) {
            const isValid = !!data.name || !!searchIdCard || !!data.credit_code;
            if (!isValid) {
                // 如果缺失，尝试从电话/账户恢复姓名
                if (data.phones && data.phones.length > 0) {
                    const phones = Array.isArray(data.phones) ? data.phones : JSON.parse(data.phones as any);
                    data.name = phones[0] || '未知人员';
                } else if (data.accounts && data.accounts.length > 0) {
                    const accounts = Array.isArray(data.accounts) ? data.accounts : JSON.parse(data.accounts as any);
                    data.name = accounts[0] || '未知人员';
                } else {
                    return null;
                }
            }
        }

        // 4. 更新或创建
        if (existing) {
            // 使用 ProfileMerger
            const updates = ProfileMerger.merge(existing, data);
            updates.updated_at = knex.fn.now() as any;

            if (Object.keys(updates).length > 1) { // >1 因为 updated_at 总是存在
                // 使用 Mapper 进行持久化
                const persistenceUpdates = ProfileMapper.toPersistence(updates);
                await ProfileRepository.update(existing.id!, persistenceUpdates, knex);
                logger.info(`[ProfileService] Updated profile #${existing.id}`);
            }
            return existing.id!;
        } else {
            const insertData: Partial<IProfile> = {
                ...data,
                id_card: searchIdCard || data.id_card,
                created_at: knex.fn.now() as any,
                updated_at: knex.fn.now() as any
            };

            // 使用 Mapper 进行持久化
            const persistenceData = ProfileMapper.toPersistence(insertData);

            // 处理遗留要求 (如果有) (例如，如果 Repo 期望空数组为 '[]')
            // ProfileMapper 不会强制将未定义字段设为 '[]'，除非我们传递它们。
            // 旧逻辑检查：if (!insertData[field]) insertData[field] = '[]';
            // 如果需要，我们可以在本地复制该逻辑，或者更新 ProfileMapper/Repo。
            // ProfileMapper 更干净。让我们假设 Repo 处理可空或默认值？
            // 实际上，SQLite 列大多是可空的。'[]' 只是一个字符串。
            // 如果我们想要 '[]' 默认值，我们应该确保它。

            // 如果使用 Mapper 导致未定义，让我们添加默认空数组？
            // 或者只是信任 Mapper。
            // 为了稳健性，如果缺失，让我们将数组字段的默认值保留为 '[]'，
            // 因为前端可能期望有效的 JSON 数组字符串。
            const arrayFields = ['phones', 'accounts', 'addresses', 'vehicles', 'properties', 'companies', 'passports', 'tags'];
            for (const f of arrayFields) {
                if (!persistenceData[f]) persistenceData[f] = '[]';
            }
            if (!persistenceData.driver_license) persistenceData.driver_license = '{}';
            if (!persistenceData.extra_data) persistenceData.extra_data = '{}';

            const ids = await ProfileRepository.create(persistenceData, knex);
            return ids[0];
        }
    }

    static async batchCreateOrUpdate(knex: Knex, profiles: Partial<IProfile>[]): Promise<Map<string | number, number>> {
        return ProfileBatchWriteService.batchCreateOrUpdate(knex, profiles);
    }

    static async linkToProfile(knex: Knex, profileId: number, sourceTable: string, sourceId: number | string, role: string = 'owner'): Promise<boolean> {
        return ProfileLinkService.linkToProfile(knex, profileId, sourceTable, sourceId, role);
    }

    static async batchLinkToProfile(knex: Knex, links: { profile_id: number, source_table: string, source_id: string | number, role?: string }[]): Promise<void> {
        return ProfileLinkService.batchLinkToProfile(knex, links);
    }

    static async unlinkAttribute(knex: Knex, profileId: number, field: string, value: string): Promise<{ success: boolean; message?: string }> {
        return ProfileLinkService.unlinkAttribute(knex, profileId, field, value);
    }
}

export default ProfileWriteService;