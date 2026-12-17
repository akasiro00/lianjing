import type { SystemAnalysisV1RunResult } from './systemAnalysisPluginV1Runner';

const MAX_PAGE_SIZE = 1_000;
// completed 结果持有完整数据集/provider，历史上无任何自动清理，渲染进程卸载钩子不触发时纯泄漏。
// 上限 + 空闲 TTL：正在翻页的结果每次访问会刷新时间，不会被误逐出
const MAX_COMPLETED_EXECUTIONS = 8;
const COMPLETED_IDLE_TTL_MS = 30 * 60 * 1_000;

interface ActiveExecution { controller: AbortController; caseId?: string }
interface CompletedExecution {
    controller: AbortController;
    result: SystemAnalysisV1RunResult;
    lastAccessedAt: number;
    caseId?: string;
}

export interface AnalysisPluginV1DatasetPage {
    datasetId: string;
    definition: SystemAnalysisV1RunResult['temporaryDatasets'][string]['definition'];
    rows: SystemAnalysisV1RunResult['temporaryDatasets'][string]['rows'];
    nextCursor: string | null;
}

export interface AnalysisPluginV1DatasetSnapshot {
    datasetId: string;
    definition: SystemAnalysisV1RunResult['temporaryDatasets'][string]['definition'];
    rows: SystemAnalysisV1RunResult['temporaryDatasets'][string]['rows'];
}

function encodeCursor(offset: number): string {
    return Buffer.from(JSON.stringify({ offset }), 'utf8').toString('base64url');
}

function decodeCursor(cursor: string | null): number {
    if (!cursor) return 0;
    try {
        const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as { offset?: unknown };
        if (!Number.isInteger(parsed.offset) || Number(parsed.offset) < 0) throw new Error('invalid offset');
        return Number(parsed.offset);
    } catch (error) {
        throw new Error(`Invalid result cursor: ${error instanceof Error ? error.message : String(error)}`);
    }
}

export class AnalysisPluginV1ExecutionRegistry {
    private readonly active = new Map<string, ActiveExecution>();
    private readonly completed = new Map<string, CompletedExecution>();

    begin(executionId: string, controller: AbortController, caseId?: string | number): void {
        if (this.active.size > 0) throw new Error('Only one analysis algorithm can run at a time');
        if (this.completed.has(executionId)) throw new Error(`Analysis execution already exists: ${executionId}`);
        this.active.set(executionId, { controller, caseId: caseId === undefined ? undefined : String(caseId) });
    }

    complete(executionId: string, result: SystemAnalysisV1RunResult): void {
        const active = this.active.get(executionId);
        if (!active) throw new Error(`Analysis execution is not active: ${executionId}`);
        this.active.delete(executionId);
        this.completed.set(executionId, { controller: active.controller, result, lastAccessedAt: Date.now(), caseId: active.caseId });
        this.evictStaleCompleted();
    }

    /** 逐出空闲超时与超量的已完成执行（最久未访问优先），释放其数据集与临时表 */
    private evictStaleCompleted(): void {
        const now = Date.now();
        const entries = Array.from(this.completed.entries())
            .sort((left, right) => left[1].lastAccessedAt - right[1].lastAccessedAt);
        for (const [executionId, entry] of entries) {
            const idleExpired = now - entry.lastAccessedAt > COMPLETED_IDLE_TTL_MS;
            const overCapacity = this.completed.size > MAX_COMPLETED_EXECUTIONS;
            if (!idleExpired && !overCapacity) break;
            entry.controller.abort(new Error('Analysis execution evicted'));
            // cleanup 失败（如案件库已被删除）不能变成 unhandledRejection
            void Promise.resolve(entry.result.cleanup()).catch(() => undefined);
            this.completed.delete(executionId);
        }
    }

    private touchCompleted(entry: CompletedExecution): void {
        entry.lastAccessedAt = Date.now();
    }

    fail(executionId: string): void {
        this.active.delete(executionId);
        this.completed.delete(executionId);
    }

    /**
     * 取消当前活动执行。全案单执行槽设计下前端在运行结束前拿不到 executionId，
     * 该方法让"取消正在运行的分析"无需 id 也能表达。只发 abort，任务表由运行流程的
     * fail()/complete() 收尾，避免执行未完全退出时新任务提前进场
     */
    cancelActive(): boolean {
        let cancelled = false;
        for (const execution of this.active.values()) {
            execution.controller.abort(new Error('Analysis execution cancelled'));
            cancelled = true;
        }
        return cancelled;
    }

    cancel(executionId: string): boolean {
        const active = this.active.get(executionId);
        if (active) {
            active.controller.abort(new Error('Analysis execution cancelled'));
            return true;
        }
        const completed = this.completed.get(executionId);
        if (!completed) return false;
        completed.controller.abort(new Error('Analysis execution cancelled'));
        void Promise.resolve(completed.result.cleanup()).catch(() => undefined);
        this.completed.delete(executionId);
        return true;
    }

    async getDatasetPage(executionId: string, datasetId: string, cursor: string | null, limit: number): Promise<AnalysisPluginV1DatasetPage> {
        if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
            throw new Error(`Result page size must be between 1 and ${MAX_PAGE_SIZE}`);
        }
        const completed = this.completed.get(executionId);
        if (!completed) throw new Error(`Analysis execution not found: ${executionId}`);
        this.touchCompleted(completed);
        const provider = completed.result.datasetProviders?.[datasetId];
        if (provider) {
            const page = await provider.getPage(cursor, limit);
            return {
                datasetId,
                definition: provider.definition,
                rows: page.rows,
                nextCursor: page.nextCursor,
            };
        }
        const dataset = completed.result.temporaryDatasets[datasetId];
        if (!dataset) throw new Error(`Temporary dataset not found: ${datasetId}`);
        const offset = decodeCursor(cursor);
        const rows = dataset.rows.slice(offset, offset + limit);
        return {
            datasetId,
            definition: dataset.definition,
            rows,
            nextCursor: offset + rows.length < dataset.rows.length ? encodeCursor(offset + rows.length) : null,
        };
    }

    getDatasetSnapshot(executionId: string, datasetId: string): AnalysisPluginV1DatasetSnapshot {
        const completed = this.completed.get(executionId);
        if (!completed) throw new Error(`Analysis execution not found: ${executionId}`);
        this.touchCompleted(completed);
        const dataset = completed.result.temporaryDatasets[datasetId];
        if (!dataset) throw new Error(`Temporary dataset not found: ${datasetId}`);
        return {
            datasetId,
            definition: dataset.definition,
            rows: dataset.rows.map(row => ({ ...row })),
        };
    }

    async cleanup(executionId: string): Promise<boolean> {
        const completed = this.completed.get(executionId);
        if (!completed) return false;
        completed.controller.abort(new Error('Analysis execution cleaned up'));
        await completed.result.cleanup();
        this.completed.delete(executionId);
        return true;
    }

    async cleanupAll(): Promise<void> {
        for (const executionId of this.completed.keys()) {
            // 单个执行清理失败（案件库已删/连接已关）不应中断其余清理
            await this.cleanup(executionId).catch(() => undefined);
        }
        for (const execution of this.active.values()) execution.controller.abort(new Error('Analysis execution registry closed'));
        this.active.clear();
    }

    /**
     * 只清理属于某个案件的执行（审查报告 L-6：删除一个案件不应清掉其他案件正在查看的分析结果）。
     * 没有记录案件的旧执行无法判断归属，按"可能属于该案件"一并清理，避免持有已删除案件库的连接。
     */
    async cleanupCase(caseId: string | number): Promise<void> {
        const key = String(caseId);
        for (const [executionId, entry] of Array.from(this.completed.entries())) {
            if (entry.caseId !== undefined && entry.caseId !== key) continue;
            await this.cleanup(executionId).catch(() => undefined);
        }
        for (const execution of this.active.values()) {
            if (execution.caseId !== undefined && execution.caseId !== key) continue;
            // 只发 abort，任务表由运行流程的 fail() 收尾
            execution.controller.abort(new Error('Analysis case deleted'));
        }
    }
}

export const analysisPluginV1ExecutionRegistry = new AnalysisPluginV1ExecutionRegistry();
