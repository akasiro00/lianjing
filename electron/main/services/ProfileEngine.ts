/**
 * @file ProfileEngine.ts
 * @description 档案引擎，负责协调档案生成、实体解析、关系构建和时间轴生成
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
import { getCaseKnex, ensureCaseTables } from '../database/knex';
import EntityResolutionService from './EntityResolutionService';
import { getContainer, getTypes } from '../di/lazyContainer';
import ProfileService from './ProfileService';
import RelationshipBuilder from './RelationshipBuilder';
import TimelineBuilder from './TimelineBuilder';
import { DataConfigService } from './DataConfigService';
import * as logger from '../utils/logger';
import { IProfile, IRelationship, IPCResponse } from '../types';

import SearchService from './SearchService';

import { injectable } from 'inversify';

@injectable()
export class ProfileEngine {
    /**
     * 为案件构建档案缓存
     * 扫描原始数据表并聚合到档案表中
     */
    static async buildProfileCache(caseId: string, dbPath: string, onProgress?: (msg: string, pct: number) => void): Promise<IPCResponse> {
        const knex = getCaseKnex(caseId, dbPath) as Knex;

        try {
            // 0. 准备 (创建索引等) - 必须在事务之外完成
            logger.info('[ProfileEngine] Step 0: Preparing...');
            await RelationshipBuilder.prepare(knex);

            await knex.transaction(async (trx) => {
                // 1. 清理现有档案数据 (目前为完全重建)
                logger.info('[ProfileEngine] Step 1: Clearing existing profile data...');
                if (onProgress) onProgress('正在清理旧数据...', 5);
                await this.clearProfiles(trx);

                // 2. 实体解析
                logger.info('[ProfileEngine] Step 2: Entity Resolution...');
                // 将子进度回调传递给 EntityResolutionService
                // EntityResolutionService 占用总进度的 50% (10% -> 60%)
                const progressBase = 10;
                const progressRange = 50;

                const erService = getContainer().get<EntityResolutionService>(getTypes().EntityResolutionService);
                await erService.extractAll(trx, (msg: any, stepPct: any) => {
                    if (onProgress) onProgress(msg, progressBase + (stepPct * progressRange));
                });

                // 2.5 全局去重 (合并同名档案)
                // 这处理了一个来源有 ID 而另一个没有 ID，且在不同批次中处理的情况
                logger.info('[ProfileEngine] Step 2.5: Global Deduplication...');
                if (onProgress) onProgress('正在进行全局去重...', 55);
                await ProfileService.mergeAllDuplicates(trx);

                // 3. 关系构建
                logger.info('[ProfileEngine] Step 3: Relationship Building...');
                if (onProgress) onProgress('正在构建资金关系...', 60);
                await RelationshipBuilder.buildBankRelationships(trx);

                if (onProgress) onProgress('正在构建通话关系...', 70);
                await RelationshipBuilder.buildCallRelationships(trx);

                if (onProgress) onProgress('正在挖掘同行关系...', 75);
                await RelationshipBuilder.buildCoTravelRelationships(trx);

                if (onProgress) onProgress('正在探测同住关系...', 78);
                await RelationshipBuilder.buildCoAccommodationRelationships(trx);

                // 4. 时间轴构建
                logger.info('[ProfileEngine] Step 4: Timeline Building...');
                if (onProgress) onProgress('正在生成时间轴...', 80);
                await TimelineBuilder.build(trx);

                logger.info('[ProfileEngine] Profile build completed successfully.');
            });

            // 5. 重建搜索索引 (必须在事务提交后完成，以避免 SQLITE_BUSY)
            logger.info('[ProfileEngine] Step 5: Rebuilding Search Index...');
            if (onProgress) onProgress('正在重建搜索索引...', 90);
            await SearchService.rebuildIndex(Number(caseId));

            if (onProgress) onProgress('画像生成完成', 100);

            return { success: true };
        } catch (error: any) {
            logger.error('Profile build failed', { error });
            throw error;
            // return { success: false, message: error.message }; 
        }
    }

    /**
     * 获取档案实体列表
     */
    static async getEntities(caseId: string, dbPath: string): Promise<IProfile[]> {
        const knex = getCaseKnex(caseId, dbPath) as Knex;
        const entities = await knex('profile_entities').select('*').limit(100);

        // 解析照片路径
        return entities.map(entity => ({
            ...entity,
            photo_path: ProfileService.resolvePhotoPath(knex, entity.photo_path)
        }));
    }

    /**
     * 获取图谱数据
     */
    static async getGraphData(caseId: string, dbPath: string): Promise<{ nodes: any[]; edges: any[] }> {
        const knex = getCaseKnex(caseId, dbPath) as Knex;

        const nodes = await knex('profile_entities').select('id', 'name', 'entity_type as type').limit(100);
        // 使用档案 ID 进行链接以匹配节点 ID
        const edges = await knex('profile_relationships')
            .whereNotNull('source_profile_id')
            .whereNotNull('target_profile_id')
            .select('source_profile_id as source', 'target_profile_id as target', 'weight', 'relation_type')
            .orderBy('weight', 'desc')
            .limit(200);

        // 确保节点集包含所有边端点
        const nodeIds = new Set(nodes.map((n: any) => n.id));
        const validEdges = edges.filter((e: any) => nodeIds.has(e.source) && nodeIds.has(e.target));

        return { nodes, edges: validEdges };
    }

    /**
     * 获取实体的事件时间轴
     */
    static async getTimeline(caseId: string, dbPath: string, profileId: number): Promise<any[]> {
        const knex = getCaseKnex(caseId, dbPath) as Knex;

        // 1. 获取档案以查找所有标识符
        const profile = await knex('profile_entities').where('id', profileId).first() as IProfile;
        if (!profile) return [];

        const identifiers = new Set<string>();
        if (profile.id_card) identifiers.add(profile.id_card);
        if (profile.credit_code) identifiers.add(profile.credit_code);

        try {
            // @ts-ignore
            const phones = JSON.parse(profile.phones || '[]');
            phones.forEach((p: any) => identifiers.add(p));
        } catch (e) { }

        try {
            // @ts-ignore
            const accounts = JSON.parse(profile.accounts || '[]');
            accounts.forEach((a: any) => identifiers.add(a));
        } catch (e) { }

        const ids = Array.from(identifiers);
        if (ids.length === 0) return [];

        return await knex('profile_timeline')
            .whereIn('identifier', ids)
            .orderBy('event_time', 'desc')
            .limit(200);
    }

    /**
     * 清除所有档案数据
     */
    static async clearProfiles(knex: Knex): Promise<void> {
        await knex('profile_entities').del();
        await knex('profile_relationships').del();
        await knex('profile_timeline').del();
    }
    /**
     * 验证架构 (用于测试)
     */
    static async verifySchema(knex: Knex): Promise<void> {
        const config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
        await ensureCaseTables(knex, config);
    }
}

export default ProfileEngine;
