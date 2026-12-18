import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as loggerModule from '../../electron/main/utils/logger';

describe('logger 只读工作目录与路径解析', () => {
    const tempDirs: string[] = [];

    function makeTempDir(prefix: string): string {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
        tempDirs.push(dir);
        return dir;
    }

    afterEach(() => {
        vi.restoreAllMocks();
        for (const dir of tempDirs.splice(0)) {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('resolveLogDirectory 按优先级返回候选目录且绝不回退到 process.cwd()', () => {
        const resolveLogDirectory = (loggerModule as any).resolveLogDirectory as (opts?: any) => string[];
        expect(typeof resolveLogDirectory).toBe('function');

        const candidates = resolveLogDirectory({
            workerData: {
                logDir: '/var/custom-worker-logs',
                userDataPath: '/home/kylin/.config/ljxt',
            },
            env: {
                LJXT_LOG_DIR: '/var/env-logs',
                LJXT_USER_DATA_PATH: '/var/env-user-data',
            },
            homedir: '/home/kylin',
            tmpdir: '/tmp',
        });

        expect(candidates[0]).toBe('/var/custom-worker-logs');
        expect(candidates).toContain('/var/env-logs');
        expect(candidates).toContain(path.join('/home/kylin/.config/ljxt', 'logs'));
        expect(candidates).toContain(path.join('/home/kylin', '.config', 'ljxt', 'logs'));
        expect(candidates).toContain(path.join('/tmp', 'ljxt-logs'));
        expect(candidates).not.toContain(path.join(process.cwd(), 'logs'));
    });

    it('非 Electron 且无 workerData 时回退到 ~/.config/ljxt/logs 与 tmpdir，而非 process.cwd()', () => {
        const resolveLogDirectory = (loggerModule as any).resolveLogDirectory as (opts?: any) => string[];
        const candidates = resolveLogDirectory({
            env: {},
            homedir: '/home/kylin',
            tmpdir: '/tmp',
        });

        expect(candidates).toEqual([
            path.join('/home/kylin', '.config', 'ljxt', 'logs'),
            path.join('/tmp', 'ljxt-logs'),
        ]);
    });

    it('ensureWritableLogDirectory 在前置候选目录不可写时自动降级到后续可写目录', () => {
        const ensureWritableLogDirectory = (loggerModule as any).ensureWritableLogDirectory as (
            candidates: string[],
            fsOps?: { mkdirSync: typeof fs.mkdirSync; accessSync: typeof fs.accessSync },
        ) => string | null;
        expect(typeof ensureWritableLogDirectory).toBe('function');

        const writableParent = makeTempDir('ljxt-log-ok-');
        const fallbackDir = path.join(writableParent, 'logs');
        const readonlyDir = path.join(writableParent, 'readonly-dir');

        const result = ensureWritableLogDirectory([readonlyDir, fallbackDir], {
            mkdirSync: ((target: fs.PathLike, opts?: any) => {
                if (String(target) === readonlyDir) {
                    const err: any = new Error(`EACCES: permission denied, mkdir '${readonlyDir}'`);
                    err.code = 'EACCES';
                    throw err;
                }
                return fs.mkdirSync(target, opts);
            }) as typeof fs.mkdirSync,
            accessSync: fs.accessSync,
        });

        expect(result).toBe(fallbackDir);
        expect(fs.existsSync(fallbackDir)).toBe(true);
    });

    it('ensureWritableLogDirectory 在全部候选目录不可写时返回 null 而不抛异常', () => {
        const ensureWritableLogDirectory = (loggerModule as any).ensureWritableLogDirectory as (
            candidates: string[],
            fsOps?: { mkdirSync: typeof fs.mkdirSync; accessSync: typeof fs.accessSync },
        ) => string | null;

        const result = ensureWritableLogDirectory(['/readonly/a', '/readonly/b'], {
            mkdirSync: (() => {
                const err: any = new Error('EACCES: permission denied');
                err.code = 'EACCES';
                throw err;
            }) as typeof fs.mkdirSync,
            accessSync: fs.accessSync,
        });

        expect(result).toBeNull();
    });

    it('导出 getLogDir 以便主进程透传当前可写日志目录给 Worker', () => {
        const getLogDir = (loggerModule as any).getLogDir as () => string | null;
        expect(typeof getLogDir).toBe('function');
        const logDir = getLogDir();
        if (logDir) {
            expect(path.resolve(logDir)).not.toBe(path.resolve(process.cwd(), 'logs'));
        }
    });
});
