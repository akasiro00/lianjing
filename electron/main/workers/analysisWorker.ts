/**
 * @file analysisWorker.ts
 * @description 分析 Worker 线程，处理耗时的分析任务（插件执行、闭环检测）
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { parentPort } from 'worker_threads';
import { getCaseKnex, initMainKnex } from '../database/knex';
import { bankTransactionDirectionSql } from '../database/transactionDirectionSql';
import * as logger from '../utils/logger';

if (!parentPort) {
    throw new Error('分析 Worker 必须作为 worker 线程运行');
}

parentPort.on('message', async (message) => {
    const { type, taskId, payload } = message;
    if (!taskId) return;
    try {
        if (payload?.projectRoot) initMainKnex(payload.projectRoot);
        if (type !== 'DETECT_CYCLES') throw new Error(`未知任务类型: ${type}`);
        const { caseId, threshold, maxDepth, dbPath, targetAccounts } = payload;
        const result = await detectCycles(caseId, dbPath, threshold, maxDepth, targetAccounts);
        parentPort?.postMessage({ type: 'SUCCESS', taskId, data: result });
    } catch (error: any) {
        logger.error('[Worker] 任务失败', { taskId, type, error: error.message });
        parentPort?.postMessage({ type: 'ERROR', taskId, error: error.message });
    }
});

async function detectCycles(caseId: number, dbPath: string, threshold: number, maxDepth: number, targetAccounts?: string[]): Promise<{ cycles: string[][]; truncated: boolean }> {
    const knex = getCaseKnex(caseId, dbPath);

    // 0. 构建 账号 -> 实体 映射
    const profiles = await knex('profile_entities').select('name', 'accounts');
    const accountToEntity = new Map<string, string>();

    for (const p of profiles) {
        if (!p.name || !p.accounts) continue;
        try {
            const accounts = JSON.parse(p.accounts);
            if (Array.isArray(accounts)) {
                for (const acc of accounts) {
                    accountToEntity.set(acc, p.name);
                }
            } else {
                accountToEntity.set(p.accounts, p.name);
            }
        } catch (e) { }
    }

    const resolveNode = (id: string) => accountToEntity.get(id) || id;

    // 解析目标账户为目标节点 (名称) 以进行过滤
    const targetNodes = new Set<string>();
    if (targetAccounts) {
        for (const acc of targetAccounts) {
            targetNodes.add(resolveNode(acc));
        }
    }

    // 库内金额统一存正数，方向由借贷标志表示，必须用统一的方向表达式判定（只看金额正负时每一笔都会被当成流入）
    const hasDebitCreditFlag = await knex.schema.hasColumn('bank_transactions', 'debit_credit_flag');
    const directionSql = bankTransactionDirectionSql({ hasDebitCreditFlag, hasAmount: true });

    // 1. 流出
    const outRows = await knex('bank_transactions')
        .whereRaw(`${directionSql} = 'out'`)
        .andWhereRaw('ABS(amount) >= ?', [threshold])
        .groupBy('card_number', 'opponent_account')
        .select('card_number as source', 'opponent_account as target');

    // 2. 流入
    const inRows = await knex('bank_transactions')
        .whereRaw(`${directionSql} = 'in'`)
        .andWhereRaw('ABS(amount) >= ?', [threshold])
        .groupBy('card_number', 'opponent_account')
        .select('opponent_account as source', 'card_number as target');

    // Set 邻接表：旧实现用 Array.includes 去重，枢纽账户（上万邻居）下建图退化为 O(E²)
    const adj = new Map<string, Set<string>>();

    const addEdge = (uRaw: string, vRaw: string) => {
        if (!uRaw || !vRaw) return;
        const u = resolveNode(uRaw);
        const v = resolveNode(vRaw);

        if (u === v) return;

        let neighbors = adj.get(u);
        if (!neighbors) {
            neighbors = new Set();
            adj.set(u, neighbors);
        }
        neighbors.add(v);
    };

    for (const r of outRows) addEdge(r.source, r.target);
    for (const r of inRows) addEdge(r.source, r.target);

    // 硬性上限：简单路径枚举在稠密图下是指数级的，没有步数/结果上限时
    // worker 会在 WorkerManager 超时后继续空转，并因单 worker 串行阻塞后续所有任务
    const MAX_CYCLES = 1_000;
    const MAX_DFS_STEPS = 5_000_000;
    const effectiveMaxDepth = Math.min(Math.max(2, Number(maxDepth) || 6), 12);

    const cycles: string[][] = [];
    const recursionStack = new Set<string>();
    const path: string[] = [];
    const uniqueCycles = new Set<string>();
    let dfsSteps = 0;
    let truncated = false;

    function dfs(node: string) {
        if (truncated) return;
        if (++dfsSteps > MAX_DFS_STEPS || cycles.length >= MAX_CYCLES) {
            truncated = true;
            return;
        }
        recursionStack.add(node);
        path.push(node);

        const neighbors = adj.get(node);
        if (neighbors) {
            for (const neighbor of neighbors) {
                if (truncated) break;
                if (recursionStack.has(neighbor)) {
                    const index = path.indexOf(neighbor);
                    if (index !== -1) {
                        const cycleNodes = path.slice(index);

                        let minNode = cycleNodes[0];
                        let minIdx = 0;
                        for (let i = 1; i < cycleNodes.length; i++) {
                            if (cycleNodes[i] < minNode) {
                                minNode = cycleNodes[i];
                                minIdx = i;
                            }
                        }

                        const canonical = [...cycleNodes.slice(minIdx), ...cycleNodes.slice(0, minIdx)];
                        const key = canonical.join('->');

                        if (cycleNodes.length >= 2 && !uniqueCycles.has(key)) {
                            let relevant = true;
                            // 通过 targetNodes (名称) 过滤
                            if (targetNodes.size > 0) {
                                relevant = cycleNodes.some(n => targetNodes.has(n));
                            }

                            if (relevant) {
                                uniqueCycles.add(key);
                                cycles.push([...cycleNodes, neighbor]);
                            }
                        }
                    }
                } else {
                    if (path.length < effectiveMaxDepth) {
                        dfs(neighbor);
                    }
                }
            }
        }

        recursionStack.delete(node);
        path.pop();
    }

    for (const node of adj.keys()) {
        if (truncated) break;
        dfs(node);
    }

    if (truncated) {
        logger.warn('[Worker] 闭环检测达到步数/结果上限，返回部分结果', {
            cycles: cycles.length,
            dfsSteps,
            nodes: adj.size,
        });
    }

    return { cycles, truncated };
}
