/**
 * @file ProfileIntelligenceService.ts
 * @description 档案智能服务，提供档案匹配、合并和去重的高级逻辑
 * @author xq
 * @date 2025-01-16 13:05:00
 */
import { Knex } from 'knex';
import { IProfile } from '../../types';
import ProfileRepository from '../../repositories/ProfileRepository';
import { ProfileMerger } from '../core/ProfileMerger';
import { WeightedMatcher } from './WeightedMatcher';
import * as logger from '../../utils/logger';
import { IDCardCleaner } from '../cleaners';
import { ProfileMapper } from '../../database/mappers/ProfileMapper';

// Re-check WeightedMatcher location. 
// ProfileService import: import { WeightedMatcher } from './profile/WeightedMatcher';
// ProfileService is in `services`. So `services/profile/WeightedMatcher.ts`.
// ProfileIntelligenceService is in `services/profile`.
// So import should be `import { WeightedMatcher } from './WeightedMatcher';`

export class ProfileIntelligenceService {

    /**
     * 使用 WeightedMatcher 查找档案数据的最佳匹配
     */
    static async findBestMatch(knex: Knex, data: Partial<IProfile>): Promise<{ profile: IProfile, score: number } | null> {
        // 需要动态加载 WeightedMatcher 或修正导入
        const matchResult = await WeightedMatcher.findBestMatch(knex, data);
        if (matchResult && matchResult.profile) {
            return {
                profile: ProfileMapper.toDomain(matchResult.profile),
                score: matchResult.score
            };
        }
        return null;
    }

    /**
     * 全局去重合并逻辑
     */
    static async mergeAllDuplicates(knex: Knex): Promise<number> {
        logger.info('[ProfileIntelligence] Starting global duplicate merge...');
        let mergedCount = 0;

        const duplicates = await knex('profile_entities')
            .select('name')
            .count('* as count')
            .groupBy('name')
            .having('count', '>', 1);

        for (const { name } of duplicates) {
            if (!name) continue;
            const profiles = await knex('profile_entities').where('name', name).select('*');
            if (profiles.length < 2) continue;

            // 排序：有身份证的档案优先，然后按 ID 升序
            profiles.sort((a, b) => {
                const hasIdA = !!a.id_card;
                const hasIdB = !!b.id_card;
                if (hasIdA !== hasIdB) return hasIdA ? -1 : 1;
                return a.id - b.id;
            });

            const bestProfile = profiles[0];
            const others = profiles.slice(1);

            for (const other of others) {
                // 使用 ProfileMerger (纯逻辑)
                const updates = ProfileMerger.merge(bestProfile, other);

                // 移动链接：逐条"插入或忽略重复"后再删源链接。
                // 旧实现整体 update 一旦命中任何一条唯一冲突，就把 other 的全部链接删掉（含未重复的），造成链接丢失
                const otherLinks = await knex('profile_data_links').where('profile_id', other.id);
                for (const link of otherLinks) {
                    const { id: _linkId, ...linkData } = link;
                    await knex('profile_data_links').insert({
                        ...linkData,
                        profile_id: bestProfile.id
                    }).onConflict(['profile_id', 'source_table', 'source_id', 'role']).ignore();
                }
                await knex('profile_data_links').where('profile_id', other.id).delete();

                // 删除 'other'
                await ProfileRepository.delete(other.id, knex);
                mergedCount++;

                // 将更新应用到 DB 中的 bestProfile
                if (Object.keys(updates).length > 0) {
                    updates.updated_at = knex.fn.now() as any;

                    // 通过 Mapper 字符串化
                    const persistenceUpdates = ProfileMapper.toPersistence(updates);

                    await ProfileRepository.update(bestProfile.id, persistenceUpdates, knex);

                    // 更新内存中的 bestProfile 以供下一次迭代
                    Object.assign(bestProfile, persistenceUpdates);
                }
            }
        }
        return mergedCount;
    }

    /**
     * 手动合并档案实体
     * @param knex 数据库连接
     * @param targetId 主档案 ID
     * @param sourceIds 要合并的源档案 ID 数组
     */
    static async manualMerge(knex: Knex, targetId: number, sourceIds: number[]): Promise<{ success: boolean; message?: string }> {
        logger.info(`[ProfileIntelligence] Manual merging sources [${sourceIds}] into target #${targetId}`);

        try {
            await knex.transaction(async (trx) => {
                // 1. 获取目标档案
                const targetRow = await trx('profile_entities').where('id', targetId).first();
                if (!targetRow) throw new Error(`Target profile #${targetId} not found`);
                const target = ProfileMapper.toDomain(targetRow);

                // 2. 遍历合并源档案
                for (const sourceId of sourceIds) {
                    if (sourceId === targetId) continue;

                    const sourceRow = await trx('profile_entities').where('id', sourceId).first();
                    if (!sourceRow) {
                        logger.warn(`Source profile #${sourceId} not found, skipping`);
                        continue;
                    }
                    const source = ProfileMapper.toDomain(sourceRow);

                    // A. 合并字段 (原地更新 target)
                    ProfileMerger.merge(target, source);

                    // B. 迁移链接 (profile_data_links)
                    // 使用 onConflict 忽略重复链接，或者先删除后插入
                    // SQLite 不支持 update onConflict，所以我们通过查询并处理
                    const sourceLinks = await trx('profile_data_links').where('profile_id', sourceId);
                    for (const link of sourceLinks) {
                        try {
                            // 必须剔除自增主键 id 再插入：带原 id 必然撞主键（源行尚未删除），
                            // 而复合唯一列的 ON CONFLICT DO NOTHING 不覆盖主键冲突，
                            // 迁移会整体失败且随后源链接被删——合并即丢失全部数据链接
                            const { id: _sourceLinkId, ...linkData } = link;
                            await trx('profile_data_links').insert({
                                ...linkData,
                                profile_id: targetId
                            }).onConflict(['profile_id', 'source_table', 'source_id', 'role']).ignore();
                        } catch (e) {
                            logger.error(`Failed to migrate link: ${JSON.stringify(link)}`, e);
                            throw e; // 链接迁移失败必须让事务回滚，而不是静默丢链接
                        }
                    }
                    // 删除源实体的所有链接
                    await trx('profile_data_links').where('profile_id', sourceId).delete();

                    // C. 删除源档案实体
                    await trx('profile_entities').where('id', sourceId).delete();
                }

                // 3. 持久化合并后的目标档案
                const persistenceUpdates = ProfileMapper.toPersistence(target);
                persistenceUpdates.updated_at = trx.fn.now() as any;
                
                // 去掉 id 免得误报
                delete (persistenceUpdates as any).id;

                await trx('profile_entities').where('id', targetId).update(persistenceUpdates);
            });

            return { success: true };
        } catch (error: any) {
            logger.error('[ProfileIntelligence] Manual merge failed:', error);
            return { success: false, message: error.message };
        }
    }
}
