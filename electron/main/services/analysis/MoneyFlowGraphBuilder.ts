/**
 * @file MoneyFlowGraphBuilder.ts
 * @description 资金流向图构建器，用于构建资金流向分析中的节点和连线
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { IMoneyFlowNode, IMoneyFlowLink, IMoneyFlowResult } from '../interfaces/IMoneyFlowService';

export class MoneyFlowGraphBuilder {
    private nodes = new Map<string, IMoneyFlowNode>();
    private links = new Map<string, IMoneyFlowLink>();
    private visited = new Set<string>();

    constructor() { }

    addNode(id: string, name: string, type: 'account' | 'person' | 'company', depth: number): boolean {
        if (!this.nodes.has(id)) {
            this.nodes.set(id, { id, name, type, depth, label: name });
            return true;
        }
        return false;
    }

    addLink(source: string, target: string, value: number, count: number, depth: number) {
        const linkKey = `${source}->${target}`;
        if (this.links.has(linkKey)) {
            const existing = this.links.get(linkKey)!;
            existing.value += value;
            existing.count += count;
        } else {
            this.links.set(linkKey, {
                source,
                target,
                value,
                count,
                depth
            });
        }
    }

    markVisited(id: string) {
        this.visited.add(id);
    }

    hasVisited(id: string): boolean {
        return this.visited.has(id);
    }

    hasNode(id: string): boolean {
        return this.nodes.has(id);
    }

    toResult() {
        return {
            nodes: Array.from(this.nodes.values()),
            links: Array.from(this.links.values())
        };
    }
}
