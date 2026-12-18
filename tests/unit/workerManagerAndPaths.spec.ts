import { EventEmitter } from 'events';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as knexModule from '../../electron/main/database/knex';
import { ProfileQueryService } from '../../electron/main/services/profile/ProfileQueryService';

const createdWorkers: Array<{ scriptPath: string; options: any; instance: MockWorker }> = [];

class MockWorker extends EventEmitter {
    public postMessage = vi.fn();
    public terminate = vi.fn().mockResolvedValue(0);
}

vi.mock('electron', () => ({
    app: {
        getPath: vi.fn((name: string) => (name === 'userData' ? '/mock/userData' : '/mock/other')),
    },
}));

vi.mock('worker_threads', () => {
    const Worker = vi.fn(function (scriptPath: string, options?: any) {
        const instance = new MockWorker();
        createdWorkers.push({ scriptPath, options, instance });
        return instance;
    });
    return { Worker, default: { Worker } };
});

describe('同源 process.cwd() 路径解析修复', () => {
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

    it('ProfileQueryService.resolvePhotoPath 解析 resources/ 照片时优先使用 getProjectRoot()', () => {
        const projectRoot = makeTempDir('ljxt-project-root-');
        const relPhoto = 'resources/images/1/photo_1.png';
        const expectedPath = path.join(projectRoot, relPhoto);
        fs.mkdirSync(path.dirname(expectedPath), { recursive: true });
        fs.writeFileSync(expectedPath, 'fake-png');

        vi.spyOn(knexModule, 'getProjectRoot').mockReturnValue(projectRoot);

        const fakeKnex = { client: { connectionSettings: {} } } as any;
        const resolved = ProfileQueryService.resolvePhotoPath(fakeKnex, relPhoto);

        expect(resolved).toBe(expectedPath);
    });
});

describe('WorkerManager 透传路径与重启上限保护', () => {
    afterEach(() => {
        createdWorkers.length = 0;
        vi.useRealTimers();
    });

    it('创建 Worker 时透传 workerData（logDir 与 userDataPath），并在连续崩溃 3 次后停止重启', async () => {
        vi.useFakeTimers();
        const { WorkerManager } = await import('../../electron/main/workers/WorkerManager');

        const manager = new WorkerManager();
        expect(createdWorkers).toHaveLength(1);
        expect(createdWorkers[0].options?.workerData?.userDataPath).toBe('/mock/userData');
        expect(createdWorkers[0].options?.workerData?.logDir).toBeTruthy();

        // 发起一个任务，Worker 崩溃时应立即 reject
        const taskPromise = manager.runTask('DETECT_CYCLES', { caseId: 1 });

        // 第 1 次崩溃（同时触发 error + exit，防重入只计 1 次）
        const w1 = createdWorkers[0].instance;
        w1.emit('error', new Error('worker crashed 1'));
        w1.emit('exit', 1);
        await expect(taskPromise).rejects.toThrow(/崩溃|退出|crash/i);

        vi.advanceTimersByTime(1100);
        expect(createdWorkers).toHaveLength(2);

        // 第 2 次崩溃
        createdWorkers[1].instance.emit('error', new Error('worker crashed 2'));
        createdWorkers[1].instance.emit('exit', 1);
        vi.advanceTimersByTime(1100);
        expect(createdWorkers).toHaveLength(3);

        // 第 3 次崩溃
        createdWorkers[2].instance.emit('error', new Error('worker crashed 3'));
        createdWorkers[2].instance.emit('exit', 1);
        vi.advanceTimersByTime(1100);
        expect(createdWorkers).toHaveLength(4);

        // 第 4 次崩溃：已达连续重启上限（3 次），不再继续重启
        createdWorkers[3].instance.emit('error', new Error('worker crashed 4'));
        createdWorkers[3].instance.emit('exit', 1);
        vi.advanceTimersByTime(5000);
        expect(createdWorkers).toHaveLength(4);

        manager.terminate();
    });
});
