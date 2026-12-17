/**
 * @file ProfileGraphService.ts
 * @description 档案图谱服务，提供档案图谱数据的获取和最短路径查找功能
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
import { GraphService } from '../GraphService';

export class ProfileGraphService {

    /**
     * 获取档案的图谱数据
     * @param knex 数据库连接
     * @param profileId 目标档案 ID
     * @param degree 分离度 (层级)
     */
    public static async getGraphData(knex: Knex, profileId: number, degree: number = 1): Promise<{ nodes: any[], edges: any[] }> {
        // 目前委托给通用的 GraphService，但允许将来进行特定于档案的图谱逻辑定制
        return GraphService.getGraphData(knex, profileId, degree);
    }

    /**
     * 使用双向 BFS 查找两个档案之间的最短路径
     * @param knex 数据库连接
     * @param startId 起始档案 ID
     * @param endId 结束档案 ID
     * @param maxDepth 最大搜索深度
     */
    public static async findPath(knex: Knex, startId: number, endId: number, maxDepth: number = 4): Promise<{ nodes: any[], edges: any[] }> {
        try {

            if (startId === endId) return { nodes: [], edges: [] };

            let startSet = new Set<number>([startId]);
            let endSet = new Set<number>([endId]);

            let startVisited = new Map<number, number>(); // id -> parentId
            let endVisited = new Map<number, number>();   // id -> parentId

            startVisited.set(startId, 0);
            endVisited.set(endId, 0);

            let intersectNode = -1;

            for (let i = 0; i < maxDepth; i++) {


                // 扩展起始集合
                if (startSet.size > 0) {
                    const nextStartSet = new Set<number>();
                    const startIds = Array.from(startSet);

                    const neighbors = await knex('profile_relationships')
                        .whereIn('source_profile_id', startIds)
                        .orWhereIn('target_profile_id', startIds)
                        .select('source_profile_id', 'target_profile_id');



                    for (const rel of neighbors) {
                        const s = rel.source_profile_id;
                        const t = rel.target_profile_id;

                        if (!s || !t) continue;

                        for (const id of startIds) {
                            if (s == id || t == id) { // 为了安全起见使用宽松相等
                                const neighbor = ((s == id) ? t : s) as number;
                                if (!startVisited.has(neighbor)) {
                                    startVisited.set(neighbor, id);
                                    nextStartSet.add(neighbor);
                                    if (endVisited.has(neighbor)) {
                                        intersectNode = neighbor;

                                        break;
                                    }
                                }
                            }
                        }
                        if (intersectNode !== -1) break;
                    }
                    startSet = nextStartSet;
                }
                if (intersectNode !== -1) break;

                // 扩展结束集合
                if (endSet.size > 0) {
                    const nextEndSet = new Set<number>();
                    const endIds = Array.from(endSet);

                    const neighbors = await knex('profile_relationships')
                        .whereIn('source_profile_id', endIds)
                        .orWhereIn('target_profile_id', endIds)
                        .select('source_profile_id', 'target_profile_id');



                    for (const rel of neighbors) {
                        const s = rel.source_profile_id;
                        const t = rel.target_profile_id;

                        for (const id of endIds) {
                            if (s == id || t == id) { // 使用宽松相等
                                const neighbor = ((s == id) ? t : s) as number;
                                if (!endVisited.has(neighbor)) {
                                    endVisited.set(neighbor, id);
                                    nextEndSet.add(neighbor);
                                    if (startVisited.has(neighbor)) {
                                        intersectNode = neighbor;

                                        break;
                                    }
                                }
                            }
                        }
                        if (intersectNode !== -1) break;
                    }
                    endSet = nextEndSet;
                }
                if (intersectNode !== -1) break;
            }

            if (intersectNode !== -1) {
                // 重构路径
                const pathNodes = new Set<number>();

                let curr = intersectNode;
                while (curr !== 0) {
                    pathNodes.add(curr);
                    curr = startVisited.get(curr) || 0;
                }

                curr = intersectNode;
                while (curr !== 0) {
                    pathNodes.add(curr);
                    curr = endVisited.get(curr) || 0;
                }

                const nodeIds = Array.from(pathNodes);


                // 获取节点详情
                const nodes = await knex('profile_entities').whereIn('id', nodeIds).select('*');

                // 获取这些节点之间的边
                const edges = await knex('profile_relationships')
                    .whereIn('source_profile_id', nodeIds)
                    .whereIn('target_profile_id', nodeIds); // 此逻辑对于仅路径边缘略有缺陷，但对于可视化是可以接受的

                return {
                    nodes: nodes.map(n => ({
                        id: n.id,
                        name: n.name,
                        type: n.entity_type,
                        category: n.entity_type === 'person' ? 0 : 1,
                        symbolSize: 30
                    })),
                    edges: edges.map(e => ({
                        id: e.id,
                        source: e.source_profile_id,
                        target: e.target_profile_id,
                        relation_type: e.relation_type,
                        weight: e.weight || 1
                    }))
                };
            }


            return { nodes: [], edges: [] };

        } catch (e: any) {
            console.error('Find Path Error:', e);
            return { nodes: [], edges: [] };
        }
    }
}
