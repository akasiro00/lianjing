/**
 * @file MoneyFlowService.ts
 * @description 资金流分析服务门面，负责资金流图、循环检测和利益链分析编排。
 */

import { Knex } from 'knex';
import { injectable, inject } from 'inversify';
import { TYPES } from '../di/types';
import * as logger from '../utils/logger';
import { getCaseDatabaseInfo, getProjectRoot } from '../database/knex';
import { WorkerManager } from '../workers/WorkerManager';
import { MoneyFlowGraphBuilder } from './analysis/MoneyFlowGraphBuilder';
import { MoneyFlowQueryBuilder } from './analysis/MoneyFlowQueryBuilder';
import { InterestChainAnalyzer } from './analysis/InterestChainAnalyzer';
import { IMoneyFlowService, IMoneyFlowResult } from './interfaces/IMoneyFlowService';
import { getMoneyFlowDetails } from './money-flow/moneyFlowDetails';
import {
    getMoneyFlowNodeTimeline,
    traceMoneyFlowReverse,
    traceMoneyFlowSource,
    traceMoneyFlowTarget,
} from './money-flow/moneyFlowTrace';
import {
    MONEY_FLOW_LIMIT_PER_NODE,
    MoneyFlowFilters,
    MoneyFlowTimelinePoint,
} from './money-flow/moneyFlowTypes';

@injectable()
export class MoneyFlowService implements IMoneyFlowService {
    constructor(
        @inject(TYPES.WorkerManager) private workerManager: WorkerManager,
        @inject(TYPES.InterestChainAnalyzer) private interestChainAnalyzer: InterestChainAnalyzer = new InterestChainAnalyzer(),
    ) { }

    async analyzeFlow(
        caseId: number,
        rootTarget: string,
        direction: 'in' | 'out' | 'both' = 'out',
        maxDepth: number = 3,
        filters?: MoneyFlowFilters,
    ): Promise<IMoneyFlowResult> {
        // maxDepth 来自渲染进程且每层扇出最高 50，未钳制时深度过大会导致 BFS 队列
        // 与查询次数失控；6 层 × 每节点 50 已远超图谱可读上限
        maxDepth = Math.min(Math.max(1, Number(maxDepth) || 3), 6);

        let knex: Knex;
        try {
            const { knex: k } = await getCaseDatabaseInfo(caseId);
            knex = k;
        } catch (error) {
            logger.error(`[MoneyFlow] Failed to get DB for case ${caseId}`, error);
            throw error;
        }

        const graphBuilder = new MoneyFlowGraphBuilder();
        // 全局节点预算：visited 集与每层 top-N 之外的最后兜底，防止极端图形下无限扩张
        const MAX_GRAPH_NODES = 5_000;
        let expandedNodes = 0;
        let truncatedAtNodes = 0;
        const queryBuilder = new MoneyFlowQueryBuilder(knex);
        const queue: { target: string; currentDepth: number }[] = [];
        const profile = await knex('profile_entities').where('name', rootTarget).first();

        if (profile) {
            logger.info(`[MoneyFlow] Resolved name '${rootTarget}' to Profile #${profile.id}`);

            let accounts: string[] = [];
            try {
                const raw = JSON.parse(profile.accounts || '[]');
                accounts = Array.isArray(raw) ? raw : [raw];
            } catch { }

            if (accounts.length > 0) {
                logger.info(`[MoneyFlow] Found ${accounts.length} accounts for '${rootTarget}'`);
                for (const account of accounts) {
                    if (!account) {
                        continue;
                    }

                    if (graphBuilder.addNode(account, profile.name || rootTarget, 'account', 0)) {
                        if (!graphBuilder.hasVisited(account)) {
                            graphBuilder.markVisited(account);
                            queue.push({ target: account, currentDepth: 0 });
                        }
                    }
                }
            } else {
                graphBuilder.addNode(rootTarget, rootTarget, 'account', 0);
                queue.push({ target: rootTarget, currentDepth: 0 });
                graphBuilder.markVisited(rootTarget);
            }
        } else {
            graphBuilder.addNode(rootTarget, rootTarget, 'account', 0);
            queue.push({ target: rootTarget, currentDepth: 0 });
            graphBuilder.markVisited(rootTarget);
        }

        while (queue.length > 0) {
            const { target, currentDepth } = queue.shift()!;
            if (currentDepth >= maxDepth) {
                continue;
            }
            if (++expandedNodes > MAX_GRAPH_NODES) {
                logger.warn(`[MoneyFlow] 图谱扩展达到 ${MAX_GRAPH_NODES} 节点上限，返回部分结果`);
                truncatedAtNodes = MAX_GRAPH_NODES;
                break;
            }

            if (direction === 'out' || direction === 'both') {
                const outRows = await queryBuilder.buildOutFlowQuery(target, filters);
                const sortedRows = outRows.sort((a: any, b: any) => Math.abs(Number(b.total)) - Math.abs(Number(a.total)));
                const topRows = sortedRows.slice(0, MONEY_FLOW_LIMIT_PER_NODE);
                const otherRows = sortedRows.slice(MONEY_FLOW_LIMIT_PER_NODE);

                for (const row of topRows) {
                    if (!row.target_node) {
                        continue;
                    }

                    const nextNode = row.target_node;
                    const value = Math.abs(Number(row.total));
                    if (value === 0) {
                        continue;
                    }

                    if (graphBuilder.addNode(nextNode, row.opponent_name || nextNode, 'account', currentDepth + 1)) {
                        if (!graphBuilder.hasVisited(nextNode)) {
                            graphBuilder.markVisited(nextNode);
                            queue.push({ target: nextNode, currentDepth: currentDepth + 1 });
                        }
                    }

                    graphBuilder.addLink(target, nextNode, value, Number(row.cnt), currentDepth);
                }

                if (otherRows.length > 0) {
                    let otherTotal = 0;
                    let otherCount = 0;
                    otherRows.forEach((row: any) => {
                        otherTotal += Math.abs(Number(row.total));
                        otherCount += Number(row.cnt);
                    });

                    if (otherTotal > 0) {
                        const otherNodeId = `Others_OUT_${target}_${currentDepth}`;
                        graphBuilder.addNode(otherNodeId, `其他 (${otherRows.length}笔)`, 'account', currentDepth + 1);
                        graphBuilder.addLink(target, otherNodeId, otherTotal, otherCount, currentDepth);
                    }
                }
            }

            if (direction === 'in' || direction === 'both') {
                const inRows = await queryBuilder.buildInFlowQuery(target, filters);
                const sortedRows = inRows.sort((a: any, b: any) => Math.abs(Number(b.total)) - Math.abs(Number(a.total)));
                const topRows = sortedRows.slice(0, MONEY_FLOW_LIMIT_PER_NODE);
                const otherRows = sortedRows.slice(MONEY_FLOW_LIMIT_PER_NODE);

                for (const row of topRows) {
                    if (!row.source_node) {
                        continue;
                    }

                    const fromNode = row.source_node;
                    const value = Math.abs(Number(row.total));
                    if (value === 0) {
                        continue;
                    }

                    if (graphBuilder.addNode(fromNode, row.opponent_name || fromNode, 'account', currentDepth + 1)) {
                        if (direction === 'in' && !graphBuilder.hasVisited(fromNode)) {
                            graphBuilder.markVisited(fromNode);
                            queue.push({ target: fromNode, currentDepth: currentDepth + 1 });
                        }
                    }

                    graphBuilder.addLink(fromNode, target, value, Number(row.cnt), currentDepth);
                }

                if (otherRows.length > 0) {
                    let otherTotal = 0;
                    let otherCount = 0;
                    otherRows.forEach((row: any) => {
                        otherTotal += Math.abs(Number(row.total));
                        otherCount += Number(row.cnt);
                    });

                    if (otherTotal > 0) {
                        const otherNodeId = `Others_IN_${target}_${currentDepth}`;
                        graphBuilder.addNode(otherNodeId, `其他来款 (${otherRows.length}笔)`, 'account', currentDepth + 1);
                        graphBuilder.addLink(otherNodeId, target, otherTotal, otherCount, currentDepth);
                    }
                }
            }
        }

        return truncatedAtNodes
            ? { ...graphBuilder.toResult(), truncated: true, truncatedAtNodes }
            : graphBuilder.toResult();
    }

    async detectCycles(
        caseId: number,
        target?: string,
        threshold: number = 10000,
        maxDepth: number = 5,
    ): Promise<string[][]> {
        return (await this.detectCyclesWithStatus(caseId, target, threshold, maxDepth)).cycles;
    }

    /** 同 detectCycles，另外返回是否因步数/结果上限截断（审查报告 M-2：截断要告知用户） */
    async detectCyclesWithStatus(
        caseId: number,
        target?: string,
        threshold: number = 10000,
        maxDepth: number = 5,
    ): Promise<{ cycles: string[][]; truncated: boolean }> {
        try {
            const { dbPath, knex } = await getCaseDatabaseInfo(caseId);
            let targetAccounts: string[] = [];

            if (target) {
                const profile = await knex('profile_entities').where('name', target).first();
                if (profile) {
                    try {
                        const raw = JSON.parse(profile.accounts || '[]');
                        targetAccounts = Array.isArray(raw) ? raw : [raw];
                    } catch { }
                }

                if (targetAccounts.length === 0) {
                    targetAccounts = [target];
                }
            }

            let projectRoot: string;
            try {
                projectRoot = getProjectRoot();
            } catch {
                projectRoot = process.cwd();
            }

            const result = await this.workerManager.runTask<{ cycles: string[][]; truncated: boolean } | string[][]>('DETECT_CYCLES', {
                caseId,
                dbPath,
                targetAccounts,
                threshold,
                maxDepth,
                projectRoot,
            });
            if (Array.isArray(result)) return { cycles: result, truncated: false };
            return { cycles: result?.cycles || [], truncated: Boolean(result?.truncated) };
        } catch (error: any) {
            logger.error('[MoneyFlow] Failed to detect cycles', { error: error.message });
            return { cycles: [], truncated: false };
        }
    }

    async getFlowDetails(
        caseId: number,
        source: string,
        target: string,
        filters?: MoneyFlowFilters,
    ): Promise<any[]> {
        return getMoneyFlowDetails(caseId, source, target, filters);
    }

    async getNodeTimeline(caseId: number, account: string): Promise<MoneyFlowTimelinePoint[]> {
        return getMoneyFlowNodeTimeline(caseId, account);
    }

    async analyzeInterestChain(
        caseId: number,
        rootTarget: string,
        direction: 'in' | 'out' | 'both' = 'both',
        maxDepth: number = 3,
    ): Promise<any> {
        const baseGraph = await this.analyzeFlow(caseId, rootTarget, direction, maxDepth);

        if (!baseGraph.nodes || baseGraph.nodes.length === 0) {
            return { nodes: [], links: [], riskyNodes: [] };
        }

        const nodes = baseGraph.nodes.map(node => ({
            id: node.id,
            label: node.label || node.name,
            type: node.type,
        }));
        const links = baseGraph.links.map(link => ({
            source: link.source,
            target: link.target,
            weight: link.value,
            count: link.count || 0,
        }));

        const scores = this.interestChainAnalyzer.calculateBetweenness(nodes, links);
        const suspiciousIds = this.interestChainAnalyzer.detectAnomalies(nodes, links);
        const enrichedNodes = baseGraph.nodes.map(node => {
            const bcScore = scores.get(node.id) || 0;
            return {
                ...node,
                bcScore,
                isSuspicious: suspiciousIds.includes(node.id),
                riskLevel: bcScore > 10 ? 'high' : (bcScore > 5 ? 'medium' : 'low'),
            };
        });

        return {
            nodes: enrichedNodes,
            links: baseGraph.links,
            summary: {
                totalNodes: nodes.length,
                suspiciousCount: suspiciousIds.length,
                highRiskCount: enrichedNodes.filter(node => node.riskLevel === 'high').length,
            },
        };
    }

    async traceSource(
        caseId: number,
        transaction: any,
        options: { timeWindowHours?: number } = {},
    ): Promise<any[]> {
        return traceMoneyFlowSource(caseId, transaction, options);
    }

    async traceTarget(
        caseId: number,
        transaction: any,
        options: { timeWindowHours?: number } = {},
    ): Promise<any[]> {
        return traceMoneyFlowTarget(caseId, transaction, options);
    }

    async traceReverse(caseId: number, transaction: any, radius: number | null = null): Promise<any[]> {
        return traceMoneyFlowReverse(caseId, transaction, radius);
    }

    async getTransactionsWithContext(caseId: number, transaction: any, options: any = {}): Promise<any[]> {
        return this.traceReverse(caseId, transaction, options.radius || 50);
    }
}
