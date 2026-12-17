/**
 * @file ExcelDecryptionService.ts
 * @description Excel 透明解密服务：管理后台 Worker、会话级内存密码缓存、专用临时目录与密码库自动匹配
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { Worker } from 'worker_threads';
import type { Knex } from 'knex';
import * as logger from '../utils/logger';
import { DocumentPasswordService } from './DocumentPasswordService';
import {
    BUILTIN_EXCEL_DEFAULT_PASSWORD,
    decryptExcelFileToTemp,
    hasOle2Header,
    type DecryptToTempResult,
    type PasswordCandidate,
} from './excel-decryption/decryptCore';

export const PASSWORD_REQUIRED_CODE = 'PASSWORD_REQUIRED' as const;

export class PasswordRequiredError extends Error {
    readonly code = PASSWORD_REQUIRED_CODE;
    readonly filePath: string;
    readonly fileName: string;
    readonly triedCount: number;

    constructor(filePath: string, triedCount: number) {
        const fileName = path.basename(filePath);
        super(`文档 "${fileName}" 受密码保护，需要输入打开密码`);
        this.name = 'PasswordRequiredError';
        this.filePath = filePath;
        this.fileName = fileName;
        this.triedCount = triedCount;
    }
}

export interface ReadableExcelContext {
    originalPath: string;
    readablePath: string;
    decrypted: boolean;
    matchedPasswordName?: string;
    matchedPasswordId?: number;
    matchedPassword?: string;
    detectedExt?: '.xlsx' | '.xls';
}

export interface DecryptProgressEvent {
    filePath: string;
    fileName: string;
    current: number;
    total: number;
}

export interface ResolveReadableOptions {
    manualPassword?: string;
    batchPreferredPasswords?: PasswordCandidate[];
    skipStoredPasswords?: boolean;
    knexOverride?: Knex;
    onProgress?: (event: DecryptProgressEvent) => void;
}

interface SessionPasswordEntry {
    password: string;
    id?: number;
    name?: string;
}

interface PendingWorkerTask {
    resolve: (result: DecryptToTempResult) => void;
    reject: (error: Error) => void;
    onProgress?: (current: number, total: number) => void;
}

const TEMP_ROOT_DIR = path.join(os.tmpdir(), 'sjfx-decrypt');
const MAX_RECENT_PASSWORDS = 5;

const sessionPasswordCache = new Map<string, SessionPasswordEntry>();
const recentMatchedPasswords: PasswordCandidate[] = [];
let workerInstance: Worker | null = null;
let workerDisabled = false;
const pendingTasks = new Map<string, PendingWorkerTask>();

class WorkerFallbackError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'WorkerFallbackError';
    }
}

function recordRecentMatchedPassword(candidate: PasswordCandidate): void {
    if (!candidate.password) return;
    const idx = recentMatchedPasswords.findIndex((item) => item.password === candidate.password);
    if (idx >= 0) {
        recentMatchedPasswords.splice(idx, 1);
    }
    recentMatchedPasswords.unshift({
        password: candidate.password,
        id: candidate.id,
        name: candidate.name,
        source: 'batch',
    });
    if (recentMatchedPasswords.length > MAX_RECENT_PASSWORDS) {
        recentMatchedPasswords.length = MAX_RECENT_PASSWORDS;
    }
}

function getFileCacheKey(filePath: string): string {
    const resolved = path.resolve(filePath);
    try {
        const stat = fs.statSync(resolved);
        return `${resolved}|${stat.size}|${stat.mtimeMs}`;
    } catch {
        return resolved;
    }
}

function resolveWorkerScriptPath(): string | null {
    // 测试环境或 Worker 已被熔断降级时直接走同进程执行
    if (workerDisabled || process.env.VITEST || process.env.NODE_ENV === 'test') {
        return null;
    }
    const rawPath = path.join(__dirname, '../workers/excelDecryptWorker.js');
    // 打包态（asar: true）优先使用 asarUnpack 后的真实磁盘路径
    const unpackedPath = rawPath.includes('app.asar')
        ? rawPath.replace('app.asar', 'app.asar.unpacked')
        : rawPath;
    if (fs.existsSync(unpackedPath)) {
        return unpackedPath;
    }
    return fs.existsSync(rawPath) ? rawPath : null;
}

function getOrCreateWorker(): Worker | null {
    const workerPath = resolveWorkerScriptPath();
    if (!workerPath) return null;

    if (workerInstance) return workerInstance;

    try {
        const worker = new Worker(workerPath);
        worker.on('message', (msg: any) => {
            if (!msg || !msg.taskId) return;
            const pending = pendingTasks.get(msg.taskId);
            if (!pending) return;

            if (msg.type === 'progress') {
                pending.onProgress?.(msg.current, msg.total);
            } else if (msg.type === 'result') {
                pendingTasks.delete(msg.taskId);
                pending.resolve(msg.result);
            } else if (msg.type === 'error') {
                pendingTasks.delete(msg.taskId);
                pending.reject(new Error(msg.error || '解密 Worker 执行失败'));
            }
        });

        worker.on('error', (err: any) => {
            const msg = err?.message || String(err);
            logger.warn('[ExcelDecryption] Worker error, falling back to inline decryption', { error: msg });
            workerDisabled = true;
            workerInstance = null;
            rejectAllPending(new WorkerFallbackError(`解密 Worker 异常: ${msg}`));
        });

        worker.on('exit', (code) => {
            workerInstance = null;
            if (pendingTasks.size > 0) {
                logger.warn(`[ExcelDecryption] Worker exited with pending tasks (code=${code}), falling back to inline`);
                workerDisabled = true;
                rejectAllPending(new WorkerFallbackError(`解密 Worker 退出 (code=${code})`));
            } else if (code !== 0) {
                logger.warn(`[ExcelDecryption] Worker exited with code ${code}`);
            }
        });

        workerInstance = worker;
        return worker;
    } catch (error: any) {
        logger.warn('[ExcelDecryption] Failed to spawn decrypt worker, falling back to inline', {
            error: error?.message,
        });
        workerDisabled = true;
        return null;
    }
}

function rejectAllPending(error: Error): void {
    for (const [taskId, pending] of pendingTasks.entries()) {
        pendingTasks.delete(taskId);
        pending.reject(error);
    }
}

async function runDecryptTask(
    filePath: string,
    candidates: PasswordCandidate[],
    onProgress?: (current: number, total: number) => void,
): Promise<DecryptToTempResult> {
    const worker = getOrCreateWorker();
    if (!worker) {
        return decryptExcelFileToTemp(filePath, TEMP_ROOT_DIR, candidates, onProgress);
    }

    const taskId = crypto.randomUUID();
    try {
        return await new Promise<DecryptToTempResult>((resolve, reject) => {
            pendingTasks.set(taskId, { resolve, reject, onProgress });
            worker.postMessage({
                taskId,
                filePath,
                tempRootDir: TEMP_ROOT_DIR,
                candidates,
            });
        });
    } catch (error) {
        if (error instanceof WorkerFallbackError) {
            return decryptExcelFileToTemp(filePath, TEMP_ROOT_DIR, candidates, onProgress);
        }
        throw error;
    }
}

async function buildCandidateList(
    filePath: string,
    options: ResolveReadableOptions,
): Promise<PasswordCandidate[]> {
    const candidates: PasswordCandidate[] = [];

    if (options.manualPassword) {
        candidates.push({
            password: options.manualPassword,
            name: '手动输入密码',
            source: 'manual',
        });
    }

    const cached = sessionPasswordCache.get(getFileCacheKey(filePath));
    if (cached) {
        candidates.push({
            password: cached.password,
            id: cached.id,
            name: cached.name || '会话缓存密码',
            source: 'session',
        });
    }

    if (options.batchPreferredPasswords?.length) {
        candidates.push(...options.batchPreferredPasswords);
    }

    if (recentMatchedPasswords.length > 0 && !options.skipStoredPasswords) {
        candidates.push(...recentMatchedPasswords);
    }

    candidates.push({
        password: BUILTIN_EXCEL_DEFAULT_PASSWORD,
        name: 'Excel 默认加密密码',
        source: 'builtin',
    });

    if (!options.skipStoredPasswords) {
        try {
            const stored = await DocumentPasswordService.list(options.knexOverride);
            for (const row of stored) {
                candidates.push({
                    password: row.password,
                    id: row.id,
                    name: row.name,
                    source: 'stored',
                });
            }
        } catch (error: any) {
            logger.warn('[ExcelDecryption] Failed to load stored passwords', {
                error: error?.message,
            });
        }
    }

    return candidates;
}

async function safeRemoveDir(dirPath?: string): Promise<void> {
    if (!dirPath) return;
    try {
        await fs.promises.rm(dirPath, { recursive: true, force: true });
    } catch (error: any) {
        logger.warn('[ExcelDecryption] Failed to remove temp dir', {
            dirPath,
            error: error?.message,
        });
    }
}

export class ExcelDecryptionService {
    static getTempRootDir(): string {
        return TEMP_ROOT_DIR;
    }

    /**
     * 启动与退出时清理专用解密临时目录，避免崩溃残留明文文件。
     */
    static async cleanupTempRoot(): Promise<void> {
        try {
            if (fs.existsSync(TEMP_ROOT_DIR)) {
                await fs.promises.rm(TEMP_ROOT_DIR, { recursive: true, force: true });
            }
        } catch (error: any) {
            logger.warn('[ExcelDecryption] Failed to cleanup temp root', {
                error: error?.message,
            });
        }
    }

    static async terminateWorker(): Promise<void> {
        rejectAllPending(new Error('应用正在退出，解密任务已取消'));
        if (workerInstance) {
            try {
                await workerInstance.terminate();
            } catch {
                // ignore
            }
            workerInstance = null;
        }
    }

    static rememberSessionPassword(
        filePath: string,
        entry: SessionPasswordEntry,
    ): void {
        sessionPasswordCache.set(getFileCacheKey(filePath), entry);
    }

    static clearSessionCache(): void {
        sessionPasswordCache.clear();
        recentMatchedPasswords.length = 0;
    }

    /**
     * 验证手动密码是否可以解密指定文件；成功后自动写入会话缓存。
     */
    static async tryUnlockWithPassword(
        filePath: string,
        password: string,
        passwordName?: string,
        passwordId?: number,
    ): Promise<{ unlocked: boolean; encrypted: boolean; error?: string }> {
        if (!hasOle2Header(filePath)) {
            return { unlocked: true, encrypted: false };
        }
        const result = await runDecryptTask(filePath, [
            {
                password,
                id: passwordId,
                name: passwordName || '手动输入密码',
                source: 'manual',
            },
        ]);

        if (result.cleanupDir) {
            await safeRemoveDir(result.cleanupDir);
        }

        if (!result.encrypted) {
            return { unlocked: true, encrypted: false };
        }

        if (result.matched) {
            this.rememberSessionPassword(filePath, {
                password,
                id: passwordId,
                name: passwordName || '手动输入密码',
            });
            return { unlocked: true, encrypted: true };
        }

        return {
            unlocked: false,
            encrypted: true,
            error: result.unsupportedReason || '密码不正确',
        };
    }

    /**
     * 透明解析入口：
     * - 未加密文件直接透传原路径；
     * - 加密文件解密至专用临时目录执行回调，finally 中立即销毁临时目录；
     * - 密码全部失败时抛出 PasswordRequiredError。
     */
    static async withReadableFile<T>(
        filePath: string,
        options: ResolveReadableOptions,
        fn: (ctx: ReadableExcelContext) => Promise<T>,
    ): Promise<T> {
        if (!hasOle2Header(filePath)) {
            return fn({
                originalPath: filePath,
                readablePath: filePath,
                decrypted: false,
            });
        }

        const candidates = await buildCandidateList(filePath, options);
        const fileName = path.basename(filePath);
        const result = await runDecryptTask(filePath, candidates, (current, total) => {
            options.onProgress?.({
                filePath,
                fileName,
                current,
                total,
            });
        });

        try {
            if (!result.encrypted) {
                return await fn({
                    originalPath: filePath,
                    readablePath: filePath,
                    decrypted: false,
                });
            }

            if (!result.readablePath || !result.matched) {
                if (result.unsupportedReason) {
                    throw new Error(result.unsupportedReason);
                }
                throw new PasswordRequiredError(filePath, result.triedCount);
            }

            // 记录会话缓存、跨分块最近命中队列与命中统计（绝不记录明文密码到日志）
            this.rememberSessionPassword(filePath, {
                password: result.matched.password,
                id: result.matched.id,
                name: result.matched.name,
            });
            recordRecentMatchedPassword(result.matched);

            if (result.matched.source === 'stored' && result.matched.id) {
                await DocumentPasswordService.recordMatch(result.matched.id, options.knexOverride);
            }

            logger.info('[ExcelDecryption] Decrypted Excel file for processing', {
                fileName,
                source: result.matched.source,
                matchedName: result.matched.name,
                detectedExt: result.detectedExt,
            });

            return await fn({
                originalPath: filePath,
                readablePath: result.readablePath,
                decrypted: true,
                matchedPasswordName: result.matched.name,
                matchedPasswordId: result.matched.id,
                matchedPassword: result.matched.password,
                detectedExt: result.detectedExt,
            });
        } finally {
            await safeRemoveDir(result.cleanupDir);
        }
    }
}
