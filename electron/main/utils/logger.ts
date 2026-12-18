/**
 * @file logger.ts
 * @description 后端日志工具类，支持日志分级、文件轮换、压缩导出
 * @author xq
 * @date 2025-01-16 13:30:00
 */

// import { app } from 'electron'; // 移除以支持 Worker 线程
import path from 'path';
import os from 'os';
import fs from 'fs';
import * as fsPromises from 'fs/promises';
import archiver from 'archiver';
import { maskSensitiveText } from '../../common/sensitiveMask';

export interface LogDirectoryOptions {
    electronApp?: { getPath?: (name: string) => string } | null;
    workerData?: { logDir?: string; userDataPath?: string } | null;
    env?: NodeJS.ProcessEnv;
    homedir?: string;
    tmpdir?: string;
}

export function resolveLogDirectory(options: LogDirectoryOptions = {}): string[] {
    const env = options.env ?? process.env;
    const workerData = options.workerData ?? null;
    const candidates: string[] = [];

    const addCandidate = (dir?: string | null) => {
        if (typeof dir === 'string' && dir.trim()) {
            const normalized = dir.trim();
            if (!candidates.includes(normalized)) {
                candidates.push(normalized);
            }
        }
    };

    // 1. Worker 显式传入的日志目录
    addCandidate(workerData?.logDir);

    // 2. 环境变量显式指定的日志目录
    addCandidate(env.LJXT_LOG_DIR);

    // 3. Electron app.getPath('userData')/logs
    if (options.electronApp?.getPath) {
        try {
            const electronUserData = options.electronApp.getPath('userData');
            if (electronUserData) {
                addCandidate(path.join(electronUserData, 'logs'));
            }
        } catch {
            // Electron 未就绪或非 Electron 环境，继续尝试其他候选目录
        }
    }

    // 4. Worker 透传的 userDataPath/logs
    if (workerData?.userDataPath) {
        addCandidate(path.join(workerData.userDataPath, 'logs'));
    }

    // 5. 环境变量透传的 userDataPath/logs
    if (env.LJXT_USER_DATA_PATH) {
        addCandidate(path.join(env.LJXT_USER_DATA_PATH, 'logs'));
    }

    // 6. 用户家目录 ~/.config/ljxt/logs（绝不回退到可能只读的 process.cwd()）
    const homedir = options.homedir !== undefined ? options.homedir : (() => {
        try {
            return os.homedir();
        } catch {
            return '';
        }
    })();
    if (homedir) {
        addCandidate(path.join(homedir, '.config', 'ljxt', 'logs'));
    }

    // 7. 系统临时目录最终兜底
    const tmpdir = options.tmpdir !== undefined ? options.tmpdir : (() => {
        try {
            return os.tmpdir();
        } catch {
            return '';
        }
    })();
    if (tmpdir) {
        addCandidate(path.join(tmpdir, 'ljxt-logs'));
    }

    return candidates;
}

export function ensureWritableLogDirectory(
    candidates: string[],
    fsOps: { mkdirSync: typeof fs.mkdirSync; accessSync: typeof fs.accessSync } = fs
): string | null {
    for (const dir of candidates) {
        try {
            fsOps.mkdirSync(dir, { recursive: true });
            fsOps.accessSync(dir, fs.constants.W_OK);
            return dir;
        } catch {
            // 当前目录不可写，自动降级尝试下一个候选目录
        }
    }
    return null;
}

function getRuntimeElectronApp(): { getPath?: (name: string) => string } | null {
    try {
        // 动态 require electron 以避免在 Worker 线程中崩溃
        const electron = require('electron');
        return electron?.app ?? null;
    } catch {
        return null;
    }
}

function getRuntimeWorkerData(): { logDir?: string; userDataPath?: string } | null {
    try {
        const workerThreads = require('worker_threads');
        if (workerThreads?.workerData && typeof workerThreads.workerData === 'object') {
            return workerThreads.workerData;
        }
    } catch {
        // 非 worker_threads 环境忽略
    }
    return null;
}

enum LogLevel {
    DEBUG = 0,
    INFO = 1,
    WARN = 2,
    ERROR = 3
}

// 脱敏规则统一放在 electron/common/sensitiveMask.ts，日志、导出、界面共用
export { maskSensitiveText };

class Logger {
    private static instance: Logger;
    private logPath: string | null = null;
    private logQueue: string[] = [];
    private isWriting: boolean = false;
    private level: LogLevel = process.env.NODE_ENV === 'development' ? LogLevel.DEBUG : LogLevel.INFO;
    private maxLogSize = 5 * 1024 * 1024; // 5MB
    private flushInterval: NodeJS.Timeout | null = null;

    private constructor() {
        const candidates = resolveLogDirectory({
            electronApp: getRuntimeElectronApp(),
            workerData: getRuntimeWorkerData(),
            env: process.env,
        });
        const writableLogDir = ensureWritableLogDirectory(candidates);
        this.logPath = writableLogDir ? path.join(writableLogDir, 'app.log') : null;

        this.startFlushInterval();
        if (this.logPath) {
            this.log('INFO', '日志记录器已初始化', { logPath: this.logPath });
        } else {
            console.warn('[Logger] 未找到可写日志目录，已降级为仅控制台输出');
        }
    }

    public static getInstance(): Logger {
        if (!Logger.instance) {
            Logger.instance = new Logger();
        }
        return Logger.instance;
    }

    public getLogDir(): string | null {
        return this.logPath ? path.dirname(this.logPath) : null;
    }

    public setLogPath(newPath: string) {
        if (!newPath) return;
        try {
            if (!fs.existsSync(newPath)) {
                fs.mkdirSync(newPath, { recursive: true });
            }
            // 检查写入权限
            fs.accessSync(newPath, fs.constants.W_OK);

            const oldPath = this.logPath;
            this.logPath = path.join(newPath, 'app.log');
            this.log('INFO', '日志路径已更新', { oldPath, newPath: this.logPath });
        } catch (error: any) {
            this.log('ERROR', '更新日志路径失败', { error: error.message, newPath });
        }
    }

    private startFlushInterval() {
        if (this.flushInterval) clearInterval(this.flushInterval);
        this.flushInterval = setInterval(() => this.flush(), 1000);
        this.flushInterval.unref?.();
    }

    public debug(message: string, meta: any = {}): void {
        if (this.level <= LogLevel.DEBUG) {
            this.log('DEBUG', message, meta);
        }
    }

    public info(message: string, meta: any = {}): void {
        if (this.level <= LogLevel.INFO) {
            this.log('INFO', message, meta);
        }
    }

    public warn(message: string, meta: any = {}): void {
        if (this.level <= LogLevel.WARN) {
            this.log('WARN', message, meta);
        }
    }

    public error(message: string, meta: any = {}): void {
        if (this.level <= LogLevel.ERROR) {
            this.log('ERROR', message, meta);
        }
    }

    private log(level: string, message: string, meta: any): void {
        const timestamp = new Date().toISOString();
        const metaStr = Object.keys(meta).length ? JSON.stringify(meta) : '';
        // 日志会经"导出日志"外发，写入前统一脱敏证件号、卡号、手机号
        const logLine = maskSensitiveText(`[${timestamp}] [${level}] ${message} ${metaStr}`) + '\n';

        // 控制台输出
        if (process.env.NODE_ENV === 'development') {
            const consoleMethod = level.toLowerCase() === 'error' ? 'error' :
                level.toLowerCase() === 'warn' ? 'warn' : 'log';
            // @ts-ignore
            console[consoleMethod](logLine.trim());
        } else {
            // 生产环境：仅将错误记录到控制台
            if (level === 'ERROR') {
                console.error(logLine.trim());
            }
        }

        this.logQueue.push(logLine);

        if (this.logQueue.length > 100) {
            this.flush();
        }
    }

    private async flush(): Promise<void> {
        if (this.isWriting || this.logQueue.length === 0) return;
        if (!this.logPath) {
            this.logQueue = [];
            return;
        }

        this.isWriting = true;
        const targetLogPath = this.logPath;
        const chunk = this.logQueue.join('');
        this.logQueue = [];

        try {
            // 检查文件大小并在需要时轮换
            try {
                const stats = await fsPromises.stat(targetLogPath);
                if (stats.size > this.maxLogSize) {
                    await this.rotateLog();
                }
            } catch (e) {
                // 文件可能不存在，忽略
            }

            await fsPromises.appendFile(targetLogPath, chunk);
        } catch (error) {
            console.error('写入日志失败:', error);
            // 推回队列？不，丢弃以避免文件系统损坏时内存泄漏
        } finally {
            this.isWriting = false;
        }
    }

    private async rotateLog(): Promise<void> {
        if (!this.logPath) return;
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const backupPath = `${this.logPath}.${timestamp}`;
        try {
            await fsPromises.rename(this.logPath, backupPath);
            await this.trimLogs();
        } catch (e) {
            console.error('轮换日志失败:', e);
        }
    }

    private async trimLogs(): Promise<void> {
        if (!this.logPath) return;
        try {
            const logDir = path.dirname(this.logPath);
            const files = await fsPromises.readdir(logDir);
            const logFiles = files.filter(f => f.startsWith('app.log.'));

            // 按修改时间排序（最旧的在先）
            const fileStats = await Promise.all(logFiles.map(async f => {
                const p = path.join(logDir, f);
                const stat = await fsPromises.stat(p);
                return { path: p, mtime: stat.mtime.getTime() };
            }));

            fileStats.sort((a, b) => a.mtime - b.mtime);

            // 保留最近 5 个文件
            const toDelete = fileStats.slice(0, Math.max(0, fileStats.length - 5));
            for (const f of toDelete) {
                await fsPromises.unlink(f.path);
            }
        } catch (e) {
            console.error('修剪日志失败:', e);
        }
    }

    public async exportLogs(targetPath: string): Promise<void> {
        if (!this.logPath) {
            throw new Error('当前日志目录不可用，无法导出日志');
        }
        const currentLogPath = this.logPath;
        return new Promise((resolve, reject) => {
            const output = fs.createWriteStream(targetPath);
            const archive = archiver('zip', { zlib: { level: 9 } });

            output.on('close', () => resolve());
            archive.on('error', (err) => reject(err));

            archive.pipe(output);

            // 添加当前日志
            if (fs.existsSync(currentLogPath)) {
                archive.file(currentLogPath, { name: 'app.current.log' });
            }

            // 添加轮换日志
            const logDir = path.dirname(currentLogPath);
            if (fs.existsSync(logDir)) {
                const files = fs.readdirSync(logDir).filter(f => f.startsWith('app.log.'));
                for (const f of files) {
                    archive.file(path.join(logDir, f), { name: f });
                }
            }

            archive.finalize();
        });
    }
}

// 导出单例实例方法，以便于使用 import * as logger
const logger = Logger.getInstance();

export const debug = (msg: string, meta?: any) => logger.debug(msg, meta);
export const info = (msg: string, meta?: any) => logger.info(msg, meta);
export const warn = (msg: string, meta?: any) => logger.warn(msg, meta);
export const error = (msg: string, meta?: any) => logger.error(msg, meta);
export const setLogPath = (path: string) => logger.setLogPath(path);
export const getLogDir = () => logger.getLogDir();
export const exportLogs = (targetPath: string) => logger.exportLogs(targetPath);
