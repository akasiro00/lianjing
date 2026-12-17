/**
 * @file connection.ts
 * @description 数据库连接管理模块，负责主数据库和案件数据库的连接创建、复用和销毁。
 * @author xq (refactored)
 */

import knex, { Knex } from 'knex';
import path from 'path';
import fs from 'fs/promises';
import * as logger from '../utils/logger';
import { ensureCaseTables } from './schema-case';
import { getContainer, getTypes } from '../di/lazyContainer';
import { DataConfigService } from '../services/DataConfigService';

// ---- 配置 ----
const MAX_CASE_CONNECTIONS = 10;

// ---- 模块状态 ----
let mainKnex: Knex | null = null;
const caseKnexInstances = new Map<number | string, Knex>();
const caseSchemaVerified = new Set<number | string>();
const verificationPromises = new Map<string, Promise<void>>();
let projectRoot: string | null = null;

/** LRU 队列：尾部 = 最近使用，头部 = 最久未使用 */
const lruOrder: (number | string)[] = [];

function resolveStoredCaseKey(rawCaseId: number | string): number | string | null {
    const candidates: Array<number | string> = [rawCaseId, String(rawCaseId)];
    const numericId = Number(rawCaseId);
    if (!Number.isNaN(numericId)) {
        candidates.push(numericId);
    }

    return candidates.find(candidate => caseKnexInstances.has(candidate)) ?? null;
}

function removeCaseTracking(rawCaseId: number | string): void {
    const candidates = new Set<number | string>([rawCaseId, String(rawCaseId)]);
    const numericId = Number(rawCaseId);
    if (!Number.isNaN(numericId)) {
        candidates.add(numericId);
    }

    for (const candidate of candidates) {
        caseSchemaVerified.delete(candidate);
        const idx = lruOrder.indexOf(candidate);
        if (idx !== -1) {
            lruOrder.splice(idx, 1);
        }
    }
}

// ---- 内部辅助 ----

/**
 * 安全验证 Schema，避免竞态条件
 */
async function verifySchema(caseId: string, knexInstance: Knex): Promise<void> {
    if (caseSchemaVerified.has(caseId)) return;

    if (verificationPromises.has(caseId)) {
        return verificationPromises.get(caseId);
    }

    const promise = (async () => {
        try {
            let config: any;
            try {
                config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
            } catch (error) {
                logger.warn(`[DB] DataConfigService unavailable while verifying case ${caseId}; using default case schema config`, error);
            }
            await ensureCaseTables(knexInstance, config);
            caseSchemaVerified.add(caseId);
        } finally {
            verificationPromises.delete(caseId);
        }
    })();

    verificationPromises.set(caseId, promise);
    return promise;
}

/**
 * LRU 标记：将 caseId 移至队列尾部（最近使用）
 */
function touchLru(caseId: number | string): void {
    const idx = lruOrder.indexOf(caseId);
    if (idx !== -1) lruOrder.splice(idx, 1);
    lruOrder.push(caseId);
}

/**
 * LRU 淘汰：如果连接数达到上限，关闭最久未使用的连接
 * 同步从 Map 移除（阻止新的调用方复用），但不立即 destroy：
 * 正在运行的分析还持有这个实例，分页扫描每次查询都要重新取连接，立即销毁会让下一页查询失败。
 */
function evictIfNeeded(): void {
    while (caseKnexInstances.size >= MAX_CASE_CONNECTIONS && lruOrder.length > 0) {
        const oldestId = lruOrder.shift()!;
        if (caseKnexInstances.has(oldestId)) {
            logger.info(`[DB] LRU 淘汰连接: case ${oldestId} (当前 ${caseKnexInstances.size}/${MAX_CASE_CONNECTIONS})`);
            const instance = caseKnexInstances.get(oldestId)!;
            caseKnexInstances.delete(oldestId);
            caseSchemaVerified.delete(oldestId);
            destroyWhenIdle(oldestId, instance);
        }
    }
}

const EVICTED_IDLE_MS = 30_000;
const EVICTED_POLL_MS = 1_000;

/** 连接池连续空闲 EVICTED_IDLE_MS 后再销毁（期间仍有查询则重新计时） */
export function destroyWhenIdle(caseId: number | string, instance: Knex, idleMs = EVICTED_IDLE_MS, pollMs = EVICTED_POLL_MS): void {
    const pool = (instance as any)?.client?.pool;
    const isBusy = () => Boolean(pool) && (pool.numUsed() + pool.numPendingAcquires() + pool.numPendingCreates()) > 0;
    let idleSince = isBusy() ? 0 : Date.now();
    const timer = setInterval(() => {
        if (isBusy()) {
            idleSince = 0;
            return;
        }
        if (!idleSince) idleSince = Date.now();
        if (Date.now() - idleSince < idleMs) return;
        clearInterval(timer);
        instance.destroy().catch(err => logger.warn(`[DB] LRU destroy error for case ${caseId}`, err));
    }, pollMs);
    // 不阻止进程退出
    (timer as any).unref?.();
}

const CONNECTION_PRAGMAS = [
    // 导入写入期间其他连接（分析、建档）遇到锁时等待，而不是立即报 SQLITE_BUSY
    'PRAGMA busy_timeout = 10000;',
    'PRAGMA foreign_keys = ON;',
    'PRAGMA journal_mode = WAL;',
    'PRAGMA synchronous = NORMAL;',
    'PRAGMA cache_size = -64000;', // 64MB cache
    'PRAGMA mmap_size = 268435456;', // 256MB mmap
];

function createPragmaCallback() {
    return (conn: any, cb: any) => {
        const runNext = (index: number) => {
            if (index >= CONNECTION_PRAGMAS.length) return cb();
            conn.run(CONNECTION_PRAGMAS[index], (err: any) => (err ? cb(err) : runNext(index + 1)));
        };
        runNext(0);
    };
}

// ---- 导出函数 ----

/**
 * 初始化主数据库连接
 */
export function initMainKnex(rootPath: string): Knex {
    if (mainKnex) return mainKnex;

    projectRoot = rootPath;
    const mainDbPath = path.join(rootPath, 'cases.db');

    mainKnex = knex({
        client: 'sqlite3',
        connection: { filename: mainDbPath },
        useNullAsDefault: true,
        pool: {
            min: 1,
            max: 10,
            afterCreate: createPragmaCallback()
        }
    });

    return mainKnex;
}

/**
 * 获取主数据库实例
 */
export function getMainKnex(): Knex {
    if (!mainKnex) {
        throw new Error('Main database not initialized');
    }
    return mainKnex;
}

/**
 * 获取项目根路径
 */
export function getProjectRoot(): string {
    if (!projectRoot) {
        throw new Error('Project root not initialized');
    }
    return projectRoot;
}

/**
 * 获取或创建案件数据库连接
 */
export function getCaseKnex(caseId: number | string, dbPath: string): Knex {
    logger.debug(`[DB] getCaseKnex called for case ${caseId}`, { dbPath });

    if (caseKnexInstances.has(caseId)) {
        logger.debug(`[DB] Returning existing connection for case ${caseId}`);
        return caseKnexInstances.get(caseId)!;
    }

    if (!projectRoot) {
        throw new Error('Project root not initialized');
    }

    const absolutePath = path.isAbsolute(dbPath)
        ? dbPath
        : path.join(projectRoot, dbPath);

    logger.debug(`[DB] Creating new connection`, { absolutePath });

    // LRU 淘汰检查
    evictIfNeeded();

    const caseKnex = knex({
        client: 'sqlite3',
        connection: { filename: absolutePath },
        useNullAsDefault: true,
        pool: {
            min: 1,
            max: 5,
            afterCreate: createPragmaCallback()
        }
    });

    caseKnexInstances.set(caseId, caseKnex);
    touchLru(caseId);
    logger.debug(`[DB] Created and stored new connection for case ${caseId} (${caseKnexInstances.size}/${MAX_CASE_CONNECTIONS})`);
    return caseKnex;
}

/**
 * 关闭案件数据库连接
 */
export async function closeCaseKnex(rawCaseId: number | string): Promise<void> {
    const caseId = resolveStoredCaseKey(rawCaseId);
    if (caseId !== null && caseKnexInstances.has(caseId)) {
        logger.info(`[DB] 正在关闭案件 ${caseId} 的数据库连接`);
        await caseKnexInstances.get(caseId)!.destroy();
        caseKnexInstances.delete(caseId);
        removeCaseTracking(rawCaseId);
        removeCaseTracking(caseId);
        // 从 LRU 队列移除
    } else {
        logger.warn(`[DB] 未找到案件 ${caseId} 的可关闭连接`);
    }
}

/**
 * 关闭所有连接
 */
export async function closeAllConnections(): Promise<void> {
    const entries = Array.from(caseKnexInstances.entries());
    for (const [caseId, instance] of entries) {
        await instance.destroy();
    }
    caseKnexInstances.clear();
    caseSchemaVerified.clear();
    lruOrder.length = 0;

    if (mainKnex) {
        await mainKnex.destroy();
        mainKnex = null;
    }
}

/**
 * 获取案件数据库信息和连接
 */
export async function getCaseDatabaseInfo(rawCaseId: number | string): Promise<{ knex: Knex, dbPath: string, caseNumber: string | null }> {
    const caseId = String(rawCaseId);

    // 1. 尝试先从内存缓存获取
    if (caseKnexInstances.has(caseId)) {
        const instance = caseKnexInstances.get(caseId)!;
        // @ts-ignore
        const filename = instance.client.connectionSettings.filename;
        logger.debug(`[DB] Found case ${caseId} in memory cache`, { dbPath: filename });

        // 确保每个会话至少验证一次 Schema
        await verifySchema(caseId, instance);
        touchLru(caseId);

        return {
            knex: instance,
            dbPath: filename,
            caseNumber: null
        };
    }

    logger.debug(`[DB] Attempting to get database info for case ID: ${caseId}`);
    const knexInstance = getMainKnex();

    const caseInfo = await knexInstance('cases')
        .select('db_path', 'case_number')
        .where('id', caseId)
        .first();

    if (!caseInfo) {
        logger.warn(`[DB] Case not found (ID: ${caseId})`);
        throw new Error(`案件不存在 (ID: ${caseId})`);
    }

    let dbPath = caseInfo.db_path;

    // 如果不存在则创建数据库
    if (!dbPath) {
        logger.info(`[DB] No db_path found for case ${caseId}, calculating fallback path...`);

        // 获取存储路径：1. 数据库配置 2. 初始化时传入的 projectRoot (即 main.ts 的 storageRoot)
        let storageRoot = projectRoot;
        try {
            const config = await knexInstance('global_configs').where('key', 'storage_path').first();
            if (config && config.value && (await fs.stat(config.value).then(s => s.isDirectory()).catch(() => false))) {
                storageRoot = config.value;
            } else {
                logger.info(`[DB] No valid storage_path config found, falling back to: ${projectRoot}`);
            }
        } catch (err) {
            logger.warn(`[DB] Failed to read storage config fallback to projectRoot`, { error: err });
        }

        if (!storageRoot) {
            const errorMsg = "Critical: Storage root undefined. Cannot create case database.";
            logger.error(errorMsg);
            throw new Error(errorMsg);
        }

        const casesDir = path.join(storageRoot, 'cases');
        // 强制创建（递归）
        await fs.mkdir(casesDir, { recursive: true });

        dbPath = path.join(casesDir, `${caseInfo.case_number}_id${caseId}.db`);

        // 更新数据库
        await knexInstance('cases').where('id', caseId).update({ db_path: dbPath });
        logger.info(`[DB] Successfully assigned and created db path for case ${caseId}`, { dbPath });
    } else {
        // 即使路径已存在，也确保父目录存在（防止物理删除后的 SQLITE_CANTOPEN）
        try {
            const parentDir = path.dirname(dbPath);
            await fs.mkdir(parentDir, { recursive: true });
        } catch (e) {
            // 忽略创建现有目录的错误
        }
    }

    // 验证文件存在
    try {
        await fs.access(dbPath);
    } catch (e) {
        logger.warn(`[DB] Database file does not exist, creating`, { dbPath });
        const caseKnex = getCaseKnex(caseId, dbPath!);
        await verifySchema(caseId, caseKnex);
        logger.info(`[DB] Created new database file with tables`, { dbPath });
    }

    logger.debug(`[DB] Returning connection for ${dbPath}`);

    // 尝试创建连接并检查是否有效
    try {
        const caseKnex = getCaseKnex(caseId, dbPath!);

        // 确保表存在且 Schema 是最新的
        await verifySchema(caseId, caseKnex);

        // 通过运行简单查询测试连接
        await caseKnex.raw('SELECT 1 as test');
        return {
            knex: caseKnex,
            dbPath: dbPath!,
            caseNumber: caseInfo.case_number
        };
    } catch (error) {
        logger.error(`[DB] Failed to create database connection`, { dbPath, error });
        throw error;
    }
}
