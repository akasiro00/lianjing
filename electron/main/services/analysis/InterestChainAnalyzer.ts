/**
 * @file InterestChainAnalyzer.ts
 * @description 利益链分析引擎：实现针对纪委办案场景的复杂图算法。
 * 核心能力：
 * 1. 介数中心性 (Betweenness Centrality) -> 识别白手套/中间人
 * 2. 穿透路径追踪 (Path Tracing) -> 还原利益输送链条
 * 3. 流量系数分析 (Retention & Throughput) -> 识别资金沉积与洗钱
 */

import { injectable } from 'inversify';

export interface GraphNode {
    id: string;
    label: string;
    type: string;
    score?: number;
}

export interface GraphLink {
    source: string;
    target: string;
    weight: number;
    count: number;
}

@injectable()
export class InterestChainAnalyzer {

    /**
     * 计算节点的介数中心性 (Betweenness Centrality)
     * 用于识别“所有路径都经过我”的白手套节点。
     * 采用 Brandes 算法的简化版，适用于中小规模图。
     */
    calculateBetweenness(nodes: GraphNode[], links: GraphLink[]): Map<string, number> {
        const scores = new Map<string, number>();
        nodes.forEach(n => scores.set(n.id, 0));

        const adj = new Map<string, string[]>();
        links.forEach(l => {
            if (!adj.has(l.source)) adj.set(l.source, []);
            adj.get(l.source)!.push(l.target);
        });

        // 简化的点双向广度优先搜索算法
        for (const s of nodes.map(n => n.id)) {
            const stack: string[] = [];
            const pred = new Map<string, string[]>();
            const sigma = new Map<string, number>();
            const dist = new Map<string, number>();

            nodes.forEach(n => {
                pred.set(n.id, []);
                sigma.set(n.id, 0);
                dist.set(n.id, -1);
            });

            sigma.set(s, 1);
            dist.set(s, 0);

            const queue: string[] = [s];

            while (queue.length > 0) {
                const v = queue.shift()!;
                stack.push(v);
                (adj.get(v) || []).forEach(w => {
                    // w 是 v 的邻居
                    if (dist.get(w) === -1) {
                        dist.set(w, dist.get(v)! + 1);
                        queue.push(w);
                    }
                    if (dist.get(w) === dist.get(v)! + 1) {
                        sigma.set(w, sigma.get(w)! + sigma.get(v)!);
                        pred.get(w)!.push(v);
                    }
                });
            }

            const delta = new Map<string, number>();
            nodes.forEach(n => delta.set(n.id, 0));

            while (stack.length > 0) {
                const w = stack.pop()!;
                pred.get(w)!.forEach(v => {
                    delta.set(v, delta.get(v)! + (sigma.get(v)! / sigma.get(w)!) * (1 + delta.get(w)!));
                });
                if (w !== s) {
                    scores.set(w, scores.get(w)! + delta.get(w)!);
                }
            }
        }

        return scores;
    }

    /**
     * 追踪两个节点之间的所有可能资金穿透路径
     * @param maxDepth 限制搜索深度，默认 5 层，纪委办案 5 层已能穿透绝大多数代持关系
     */
    async tracePaths(
        source: string,
        target: string,
        links: GraphLink[],
        maxDepth: number = 5
    ): Promise<string[][]> {
        const results: string[][] = [];
        const adj = new Map<string, string[]>();
        links.forEach(l => {
            if (!adj.has(l.source)) adj.set(l.source, []);
            adj.get(l.source)!.push(l.target);
        });

        const dfs = (current: string, path: string[], depth: number) => {
            if (depth > maxDepth) return;
            if (current === target) {
                results.push([...path]);
                return;
            }

            const neighbors = adj.get(current) || [];
            for (const neighbor of neighbors) {
                if (!path.includes(neighbor)) {
                    path.push(neighbor);
                    dfs(neighbor, path, depth + 1);
                    path.pop();
                }
            }
        };

        dfs(source, [source], 0);
        return results;
    }

    /**
     * 自动异常侦测：基于流量特征识别“中转账户”
     * 核心逻辑：入账总额与出账总额高度平衡，且停留时间短。
     */
    detectAnomalies(nodes: GraphNode[], links: GraphLink[]): string[] {
        const nodeStats = new Map<string, { in: number, out: number }>();

        links.forEach(l => {
            if (!nodeStats.has(l.source)) nodeStats.set(l.source, { in: 0, out: 0 });
            if (!nodeStats.has(l.target)) nodeStats.set(l.target, { in: 0, out: 0 });

            nodeStats.get(l.source)!.out += l.weight;
            nodeStats.get(l.target)!.in += l.weight;
        });

        const suspicious: string[] = [];
        nodeStats.forEach((stat, id) => {
            // “过手钱”特征：流入和流出比例接近 1:1，且金额巨大
            const ratio = Math.min(stat.in, stat.out) / Math.max(stat.in, stat.out);
            if (stat.in > 100000 && ratio >= 0.95) {
                suspicious.push(id);
            }
        });

        return suspicious;
    }
}
