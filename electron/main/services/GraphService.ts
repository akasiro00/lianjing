/**
 * @file GraphService.ts
 * @description 图谱服务，用于获取档案及其关系数据以进行可视化展示
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
import * as logger from '../utils/logger';
import ProfileRepository from '../repositories/ProfileRepository';

import { injectable } from 'inversify';

@injectable()
export class GraphService {
    /**
     * 获取图谱数据 (节点和边)
     * @param knex 数据库连接
     * @param profileId 中心档案 ID
     * @param degree 关系度 (目前仅支持 1 度)
     */
    static async getGraphData(knex: Knex, profileId: number, degree: number = 1): Promise<{ nodes: any[], edges: any[] }> {
        const centerNode = await ProfileRepository.findById(profileId, knex);
        if (!centerNode) return { nodes: [], edges: [] };

        const nodesMap = new Map();
        const edges: any[] = [];

        nodesMap.set(centerNode.id, {
            id: centerNode.id,
            name: centerNode.name,
            type: centerNode['entity_type'] || centerNode.type,
            category: (centerNode['entity_type'] || centerNode.type) === 'person' ? 0 : 1,
            symbolSize: 50,
            itemStyle: { color: '#ff4d4f' }
        });

        try {
            const rels = await knex('profile_relationships')
                .where('source_profile_id', profileId)
                .orWhere('target_profile_id', profileId);

            for (const rel of rels) {
                const isSource = rel.source_profile_id === profileId;
                const otherId = isSource ? rel.target_profile_id : rel.source_profile_id;

                edges.push({
                    source: rel.source_profile_id,
                    target: rel.target_profile_id,
                    relation_type: rel.relation_type,
                    weight: rel.weight || 1,
                    created_at: rel.created_at // 包含时间戳
                });

                if (otherId && !nodesMap.has(otherId)) {
                    const otherNode = await ProfileRepository.findById(otherId, knex);
                    if (otherNode) {
                        nodesMap.set(otherId, {
                            id: otherNode.id,
                            name: otherNode.name,
                            type: otherNode['entity_type'] || otherNode.type,
                            category: (otherNode['entity_type'] || otherNode.type) === 'person' ? 0 : 1,
                            symbolSize: 30
                        });
                    }
                }
            }
        } catch (e) {
            logger.warn(`[GraphService] Fetching relationships failed: ${e}`);
        }

        return {
            nodes: Array.from(nodesMap.values()),
            edges
        }

    }
}

export default GraphService;
