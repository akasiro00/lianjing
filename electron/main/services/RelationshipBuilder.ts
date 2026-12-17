/**
 * @file RelationshipBuilder.ts
 * @description 关系构建器，负责构建实体间的关系网络 (资金往来、通话、同行等)
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
import * as logger from '../utils/logger';
import ProfileEngine from './ProfileEngine';
import TransactionRepository from '../repositories/TransactionRepository';

/**
 * RelationshipBuilder
 * 负责构建实体间的关系网络 (资金往来、通话、同行等)
 */
import { injectable } from 'inversify';

/**
 * RelationshipBuilder
 * 负责构建实体间的关系网络 (资金往来、通话、同行等)
 */
@injectable()
export class RelationshipBuilder {

    /**
     * 助手：构建 Identifier -> ProfileID 的映射以进行快速查找
     */
    private static async getIdentifierMap(knex: Knex): Promise<Map<string, number>> {
        const map = new Map<string, number>();
        // 仅选择必要的列
        const profiles = await knex('profile_entities').select('id', 'phones', 'accounts', 'id_card', 'credit_code');

        for (const p of profiles) {
            if (p.id_card) map.set(p.id_card, p.id);
            if (p.credit_code) map.set(p.credit_code, p.id);

            try {
                const phones = typeof p.phones === 'string' ? JSON.parse(p.phones) : p.phones;
                if (Array.isArray(phones)) {
                    phones.forEach((ph: string) => {
                        if (ph) map.set(String(ph).trim(), p.id);
                    });
                }
            } catch (e) { }

            try {
                const accounts = typeof p.accounts === 'string' ? JSON.parse(p.accounts) : p.accounts;
                if (Array.isArray(accounts)) {
                    accounts.forEach((acc: string) => {
                        if (acc) map.set(String(acc).trim(), p.id);
                    });
                }
            } catch (e) { }
        }
        return map;
    }

    /**
     * 准备工作：初始化索引等
     * 必须在事务开始前调用
     */
    static async prepare(knex: Knex): Promise<void> {
        await TransactionRepository.initIndexes(knex);
    }

    /**
     * 构建资金往来关系
     * @param {Object} knex Transaction
     */
    static async buildBankRelationships(knex: Knex): Promise<void> {
        try {
            logger.info('[RelationshipBuilder] Starting buildBankRelationships...');

            // 预加载标识符映射
            logger.info('[RelationshipBuilder] Loading identifier map...');
            const idMap = await this.getIdentifierMap(knex);
            logger.info(`[RelationshipBuilder] Loaded identifier map with ${idMap.size} entries.`);

            // Source -> Target (资金流向)
            logger.info('[RelationshipBuilder] Fetching transfer stats...');
            const transfers = await TransactionRepository.getTransferStats(knex);
            logger.info(`[RelationshipBuilder] Fetched ${transfers.length} transfer stats.`);

            const batchData = [];
            for (const t of transfers) {
                const sourceProfileId = idMap.get(String(t.source).trim());
                const targetProfileId = idMap.get(String(t.target_account).trim());

                batchData.push({
                    source_identifier: t.source,
                    target_name: t.target_name || '未知',
                    target_identifier: t.target_account,
                    source_profile_id: sourceProfileId || null,
                    target_profile_id: targetProfileId || null,
                    relation_type: 'bank_transfer',
                    weight: t.total_amount, // 权重 = 总金额
                    details: JSON.stringify({
                        count: t.count,
                        flow: 'out' // 简化假设
                    })
                });
            }

            if (batchData.length > 0) {
                logger.info(`[RelationshipBuilder] Inserting ${batchData.length} relationships...`);
                // SQLite 复合 SELECT 的限制是 500。使用 200 以确保安全。
                // 此外，对于较小的批次使用标准插入可能更好，但 batchInsert 处理事务。
                await knex.batchInsert('profile_relationships', batchData, 200);
                logger.info('[RelationshipBuilder] Batch insert completed.');
            } else {
                logger.info('[RelationshipBuilder] No relationships to insert.');
            }

            logger.info(`[RelationshipBuilder] Built ${batchData.length} bank relationships`);
        } catch (e: any) {
            logger.error(`[RelationshipBuilder] Error in buildBankRelationships: ${e.message}`, { stack: e.stack, error: e });
            if (!e.message.includes('no such table')) {
                logger.error(`[RelationshipBuilder] Failed to build bank relationships`, e);
            }
        }
    }

    /**
     * 构建通话关系
     * @param {Object} knex Transaction
     */
    static async buildCallRelationships(knex: Knex): Promise<void> {
        try {
            // 预加载标识符映射
            const idMap = await this.getIdentifierMap(knex);

            const calls = await knex('call_logs')
                .select(
                    'phone as source',
                    'other_number as target',
                    knex.raw('COUNT(*) as count'),
                    knex.raw('SUM(duration) as total_duration')
                )
                .whereNotNull('other_number')
                .groupBy('phone', 'other_number');

            const batchData = [];
            for (const c of calls) {
                const sourceProfileId = idMap.get(String(c.source).trim());
                const targetProfileId = idMap.get(String(c.target).trim());

                batchData.push({
                    source_identifier: c.source,
                    target_name: '未知', // 通话记录通常没有对方姓名
                    target_identifier: c.target,
                    source_profile_id: sourceProfileId || null,
                    target_profile_id: targetProfileId || null,
                    relation_type: 'call',
                    weight: c.count, // 权重 = 通话次数
                    details: JSON.stringify({
                        duration: c.total_duration
                    })
                });
            }

            if (batchData.length > 0) {
                await knex.batchInsert('profile_relationships', batchData, 1000);
            }

            logger.info(`[RelationshipBuilder] Built ${batchData.length} call relationships`);
        } catch (e: any) {
            if (!e.message.includes('no such table')) {
                logger.error(`[RelationshipBuilder] Failed to build call relationships`, e);
            }
        }
    }


    /**
     * 构建同行关系 (铁路与航班)
     */
    static async buildCoTravelRelationships(knex: Knex): Promise<void> {
        try {
            const idMap = await this.getIdentifierMap(knex);

            // 1. 铁路同行 (同一车次、同一出发时间)
            const railwayTable = 'railway_records';
            if (await knex.schema.hasTable(railwayTable)) {
                const coTravelers = await knex(railwayTable + ' as a')
                    .join(railwayTable + ' as b', function () {
                        this.on('a.train_number', '=', 'b.train_number')
                            .andOn('a.departure_time', '=', 'b.departure_time')
                            .andOn('a.id_card', '!=', 'b.id_card');
                    })
                    .select(
                        'a.id_card as source',
                        'b.id_card as target',
                        'b.name as target_name',
                        'a.train_number',
                        'a.departure_time'
                    );

                await this.processCoEventBatch(knex, idMap, coTravelers, 'co_travel', (item) => ({
                    type: 'train',
                    id: item.train_number,
                    time: item.departure_time
                }));
            }

            // 2. 航班同行
            const flightTable = 'flight_departure_records';
            if (await knex.schema.hasTable(flightTable)) {
                const coFlyers = await knex(flightTable + ' as a')
                    .join(flightTable + ' as b', function () {
                        this.on('a.flight_number', '=', 'b.flight_number')
                            .andOn('a.departure_time', '=', 'b.departure_time')
                            .andOn('a.id_card', '!=', 'b.id_card');
                    })
                    .select(
                        'a.id_card as source',
                        'b.id_card as target',
                        'a.flight_number',
                        'a.departure_time'
                    );

                await this.processCoEventBatch(knex, idMap, coFlyers, 'co_travel', (item) => ({
                    type: 'flight',
                    id: item.flight_number,
                    time: item.departure_time
                }));
            }
        } catch (e: any) {
            logger.error(`[RelationshipBuilder] buildCoTravel failed: ${e.message}`);
        }
    }

    /**
     * 构建同住关系 (同一酒店、同一时间段)
     */
    static async buildCoAccommodationRelationships(knex: Knex): Promise<void> {
        try {
            const idMap = await this.getIdentifierMap(knex);
            const table = 'accommodation_logs';
            if (!(await knex.schema.hasTable(table))) return;

            // 简化逻辑：同一地点、同一天入住
            const coStayers = await knex(table + ' as a')
                .join(table + ' as b', function () {
                    this.on(knex.raw('date(a.check_in_time) = date(b.check_in_time)'))
                        .andOn('a.hotel_name', '=', 'b.hotel_name')
                        .andOn('a.id_card', '!=', 'b.id_card');
                })
                .select(
                    'a.id_card as source',
                    'b.id_card as target',
                    'a.hotel_name',
                    'a.check_in_time'
                );

            await this.processCoEventBatch(knex, idMap, coStayers, 'co_accommodation', (item) => ({
                hotel: item.hotel_name,
                time: item.check_in_time
            }));
        } catch (e: any) {
            logger.error(`[RelationshipBuilder] buildCoAccommodation failed: ${e.message}`);
        }
    }

    /**
     * 通用批量处理共同事件关系
     */
    private static async processCoEventBatch(
        knex: Knex,
        idMap: Map<string, number>,
        items: any[],
        relationType: string,
        detailFactory: (item: any) => any
    ): Promise<void> {
        if (!items || items.length === 0) return;

        // 按 source-target 组合聚合，避免大量重复边
        const grouped = new Map<string, { source: string, target: string, count: number, details: any[] }>();

        for (const item of items) {
            const key = `${item.source}_${item.target}_${relationType}`;
            if (!grouped.has(key)) {
                grouped.set(key, { source: item.source, target: item.target, count: 0, details: [] });
            }
            const entry = grouped.get(key)!;
            entry.count++;
            entry.details.push(detailFactory(item));
        }

        const batchData = [];
        for (const entry of grouped.values()) {
            const sourceProfileId = idMap.get(String(entry.source).trim());
            const targetProfileId = idMap.get(String(entry.target).trim());

            batchData.push({
                source_identifier: entry.source,
                target_name: '关联人',
                target_identifier: entry.target,
                source_profile_id: sourceProfileId || null,
                target_profile_id: targetProfileId || null,
                relation_type: relationType,
                weight: entry.count,
                details: JSON.stringify(entry.details.slice(0, 10)) // 仅保留部分证据详情
            });
        }

        if (batchData.length > 0) {
            // 使用 upsert 逻辑或先删后增，这里简单处理：由于关系可能会变，重建时整个表会被清空（在 ProfileEngine.clearProfiles）
            await knex.batchInsert('profile_relationships', batchData, 200);
        }
    }
}

export default RelationshipBuilder;
