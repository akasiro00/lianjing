/**
 * @file logger.ts
 * @description 后端日志工具类，支持日志分级、文件轮换、压缩导出
 * @author xq
 * @date 2025-01-16 13:30:00
 */

// import { app } from 'electron'; // 移除以支持 Worker 线程
import path from 'path';
import fs from 'fs';
import * as fsPromises from 'fs/promises';
import archiver from 'archiver';
import { maskSensitiveText } from '../../common/sensitiveMask';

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
    private logPath: string;
    private logQueue: string[] = [];
    private isWriting: boolean = false;
    private level: LogLevel = process.env.NODE_ENV === 'development' ? LogLevel.DEBUG : LogLevel.INFO;
    private maxLogSize = 5 * 1024 * 1024; // 5MB
    private flushInterval: NodeJS.Timeout | null = null;

    private constructor() {
        let userDataPath: string;
        try {
            // 动态 require electron 以避免在 Worker 线程中崩溃
            const electron = require('electron');
            userDataPath = electron.app.getPath('userData');
        } catch (e) {
            // 如果应用程序未就绪或在严格的 node 环境 (Worker) 中运行时的回退
            // console.warn('Logger running in non-Electron environment (e.g. Worker). Using CWD.');
            userDataPath = process.cwd();
        }

        const logDir = path.join(userDataPath, 'logs');
        if (!fs.existsSync(logDir)) {
            fs.mkdirSync(logDir, { recursive: true });
        }
        this.logPath = path.join(logDir, 'app.log');

        this.startFlushInterval();
        this.log('INFO', '日志记录器已初始化', { logPath: this.logPath });
    }

    public static getInstance(): Logger {
        if (!Logger.instance) {
            Logger.instance = new Logger();
        }
        return Logger.instance;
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

        this.isWriting = true;
        const chunk = this.logQueue.join('');
        this.logQueue = [];

        try {
            // 检查文件大小并在需要时轮换
            try {
                const stats = await fsPromises.stat(this.logPath);
                if (stats.size > this.maxLogSize) {
                    await this.rotateLog();
                }
            } catch (e) {
                // 文件可能不存在，忽略
            }

            await fsPromises.appendFile(this.logPath, chunk);
        } catch (error) {
            console.error('写入日志失败:', error);
            // 推回队列？不，丢弃以避免文件系统损坏时内存泄漏
        } finally {
            this.isWriting = false;
        }
    }

    private async rotateLog(): Promise<void> {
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
        return new Promise((resolve, reject) => {
            const output = fs.createWriteStream(targetPath);
            const archive = archiver('zip', { zlib: { level: 9 } });

            output.on('close', () => resolve());
            archive.on('error', (err) => reject(err));

            archive.pipe(output);

            // 添加当前日志
            if (fs.existsSync(this.logPath)) {
                archive.file(this.logPath, { name: 'app.current.log' });
            }

            // 添加轮换日志
            const logDir = path.dirname(this.logPath);
            const files = fs.readdirSync(logDir).filter(f => f.startsWith('app.log.'));
            for (const f of files) {
                archive.file(path.join(logDir, f), { name: f });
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
export const exportLogs = (targetPath: string) => logger.exportLogs(targetPath);
