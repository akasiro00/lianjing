/**
 * @file WorkerManager.ts
 * @description Worker 管理器，负责创建、管理分析 Worker 线程，并调度任务
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Worker } from 'worker_threads';
import path from 'path';
import { app } from 'electron';
import { EventEmitter } from 'events';
import { injectable } from 'inversify';
import * as logger from '../utils/logger';

export interface WorkerTask {
    type: string;
    payload: any;
    id?: string;
}

const MAX_CONSECUTIVE_RESTARTS = 3;
const RESTART_DELAY_MS = 1000;

@injectable()
export class WorkerManager extends EventEmitter {
    private worker: Worker | null = null;
    private activeTasks: Map<string, { resolve: Function, reject: Function, onProgress?: Function }> = new Map();
    private isTerminating: boolean = false;
    private restartTimer: NodeJS.Timeout | null = null;
    private consecutiveRestarts: number = 0;
    private isRestartScheduled: boolean = false;

    constructor() {
        super();
        this.initWorker();
    }

    private getWorkerInitData(): { logDir?: string; userDataPath?: string } {
        const data: { logDir?: string; userDataPath?: string } = {};
        const logDir = logger.getLogDir();
        if (logDir) {
            data.logDir = logDir;
        }
        try {
            const userDataPath = app?.getPath?.('userData');
            if (userDataPath) {
                data.userDataPath = userDataPath;
            }
        } catch {
            // app 未就绪时忽略
        }
        return data;
    }

    private rejectAllActiveTasks(reason: Error) {
        if (this.activeTasks.size === 0) return;
        const pending = Array.from(this.activeTasks.values());
        this.activeTasks.clear();
        for (const task of pending) {
            task.reject(reason);
        }
    }

    private initWorker() {
        if (this.isTerminating) return;

        // 根据环境确定 worker 路径
        // 因为 WorkerManager.ts 和 analysisWorker.ts 在同一目录 (electron/main/workers)，
        // 编译后的 JS 文件也会在同一目录。
        // 所以我们可以直接在 __dirname 中查找 analysisWorker.js。

        const workerPath = path.join(__dirname, 'analysisWorker.js');
        const workerData = this.getWorkerInitData();

        try {
            const worker = new Worker(workerPath, { workerData });
            this.worker = worker;

            worker.on('message', (message) => {
                this.consecutiveRestarts = 0;
                this.handleMessage(message);
            });

            worker.on('error', (err: any) => {
                const errMsg = err?.message || String(err);
                logger.error('[WorkerManager] Worker 错误', { error: errMsg });
                if (this.worker === worker) {
                    this.worker = null;
                }
                this.rejectAllActiveTasks(new Error(`Worker 崩溃: ${errMsg}`));
                this.restartWorker(worker);
            });

            worker.on('exit', (code) => {
                if (this.worker === worker) {
                    this.worker = null;
                }
                if (code !== 0 && !this.isTerminating) {
                    logger.warn(`[WorkerManager] Worker 以退出码 ${code} 停止`);
                    this.rejectAllActiveTasks(new Error(`Worker 异常退出 (code=${code})`));
                    this.restartWorker(worker);
                }
            });

            logger.info('[WorkerManager] Worker 初始化完成');
        } catch (error: any) {
            logger.error('[WorkerManager] 初始化 worker 失败', { error: error.message });
        }
    }

    private restartWorker(failedWorker?: Worker) {
        if (this.isTerminating || this.isRestartScheduled) {
            return;
        }

        const workerToStop = failedWorker || this.worker;
        if (workerToStop) {
            try {
                workerToStop.terminate();
            } catch {
                // 忽略已退出 Worker 的终止错误
            }
            if (this.worker === workerToStop) {
                this.worker = null;
            }
        }

        if (this.consecutiveRestarts >= MAX_CONSECUTIVE_RESTARTS) {
            logger.error('[WorkerManager] Worker 连续崩溃达到上限，停止自动重启', {
                maxRestarts: MAX_CONSECUTIVE_RESTARTS,
            });
            return;
        }

        this.consecutiveRestarts += 1;
        this.isRestartScheduled = true;
        this.restartTimer = setTimeout(() => {
            this.restartTimer = null;
            this.isRestartScheduled = false;
            this.initWorker();
        }, RESTART_DELAY_MS);
        this.restartTimer.unref?.();
    }

    private handleMessage(message: any) {
        const { type, taskId, data, error } = message;

        if (taskId && this.activeTasks.has(taskId)) {
            // 注意：不能在取值前先 delete——PROGRESS 分支还需要该任务记录。
            // 旧实现先 delete 再 get(taskId)! 会得到 undefined，进度回调路径必然抛 TypeError
            const { resolve, reject, onProgress } = this.activeTasks.get(taskId)!;

            if (type === 'SUCCESS') {
                this.activeTasks.delete(taskId);
                resolve(data);
            } else if (type === 'ERROR') {
                this.activeTasks.delete(taskId);
                reject(new Error(error || '未知 worker 错误'));
            } else if (type === 'PROGRESS') {
                // 进度消息不结束任务，任务记录保持不变
                if (onProgress) {
                    onProgress(data);
                } else {
                    // 派发全局事件供需要订阅的地方使用
                    this.emit('progress', { taskId, data });
                }
            }
        } else {
            logger.warn('[WorkerManager] 收到未知任务的消息', { taskId, type });
        }
    }

    public async runTask<T>(type: string, payload: any, onProgress?: Function): Promise<T> {
        if (!this.worker) {
            throw new Error('Worker 未初始化');
        }

        const taskId = Math.random().toString(36).substring(7);

        return new Promise<T>((resolve, reject) => {
            this.activeTasks.set(taskId, { resolve, reject, onProgress });

            this.worker!.postMessage({
                type,
                taskId,
                payload
            });

            // 超时?
            setTimeout(() => {
                if (this.activeTasks.has(taskId)) {
                    this.activeTasks.delete(taskId);
                    reject(new Error('Worker 任务超时'));
                }
            }, 300000); // 5 分钟超时
        });
    }

    public terminate() {
        this.isTerminating = true;
        if (this.restartTimer) {
            clearTimeout(this.restartTimer);
            this.restartTimer = null;
        }
        this.isRestartScheduled = false;
        this.rejectAllActiveTasks(new Error('Worker 已终止'));
        if (this.worker) {
            this.worker.terminate();
            this.worker = null;
        }
    }
}

export default WorkerManager;
