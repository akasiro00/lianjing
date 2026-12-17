/**
 * @file casePackageValidation.ts
 * @description 导入外来案件包前的安全检查（审查报告 M-10）。
 *
 * manifest.json 里的哈希只能发现传输损坏：构造恶意包的人可以同时改写 manifest，
 * 所以真正的防线是这里的解压上限、条目路径检查和 case.db 可信检查。
 */
import fs from 'fs';
import sqlite3 from 'sqlite3';

export const CASE_PACKAGE_LIMITS = {
    maxEntries: 20_000,
    // 案件库可能有数 GB；这个上限防的是解压后撑爆磁盘的压缩炸弹，不是正常的大案件
    maxTotalUncompressedBytes: 20 * 1024 * 1024 * 1024,
    // 压缩比异常（1MB 以上的条目压缩比超过 1000 倍）基本只可能是压缩炸弹
    maxCompressionRatio: 1_000,
    ratioCheckMinBytes: 1024 * 1024,
};

interface ZipEntryLike {
    entryName: string;
    isDirectory: boolean;
    header: { size: number; compressedSize: number };
}

/** 解压前检查：条目数、声明的解压后总大小、压缩比、路径穿越 */
export function assertSafeZipEntries(entries: ZipEntryLike[], limits = CASE_PACKAGE_LIMITS): void {
    if (entries.length === 0) throw new Error('导入的案件包为空');
    if (entries.length > limits.maxEntries) {
        throw new Error(`案件包条目数超过上限 ${limits.maxEntries}`);
    }
    let total = 0;
    for (const entry of entries) {
        const name = entry.entryName.replace(/\\/g, '/');
        if (name.startsWith('/') || /^[a-zA-Z]:/.test(name) || name.split('/').includes('..')) {
            throw new Error(`案件包包含非法路径：${entry.entryName}`);
        }
        if (entry.isDirectory) continue;
        const size = Number(entry.header.size) || 0;
        const compressed = Number(entry.header.compressedSize) || 0;
        total += size;
        if (total > limits.maxTotalUncompressedBytes) {
            throw new Error('案件包解压后体积超过上限，可能是损坏或恶意构造的文件');
        }
        if (size >= limits.ratioCheckMinBytes && (compressed === 0 || size / compressed > limits.maxCompressionRatio)) {
            throw new Error(`案件包条目压缩比异常：${entry.entryName}`);
        }
    }
}

/**
 * manifest 必须存在且覆盖 case.db。缺少 manifest 时原实现直接跳过校验，等于默认放行。
 * ignoreIntegrity 只放宽"哈希不一致"（用户确认文件来源后手动勾选），不放宽"没有 manifest"。
 */
export function assertManifestCoversDatabase(manifest: any): void {
    const files = manifest && typeof manifest === 'object' ? manifest.files : undefined;
    if (!files || typeof files !== 'object' || !files['case.db']) {
        throw new Error('案件包缺少完整性清单（manifest.json）或清单未包含 case.db，拒绝导入');
    }
}

const SQLITE_HEADER = Buffer.from('SQLite format 3\u0000', 'binary');

function allAsync(db: sqlite3.Database, sql: string): Promise<any[]> {
    return new Promise((resolve, reject) => db.all(sql, (error, rows) => (error ? reject(error) : resolve(rows))));
}

/**
 * case.db 可信检查：必须是 SQLite 文件、结构完好。
 */
export async function assertTrustedCaseDatabase(dbPath: string): Promise<void> {
    const handle = await fs.promises.open(dbPath, 'r');
    try {
        const header = Buffer.alloc(SQLITE_HEADER.length);
        await handle.read(header, 0, header.length, 0);
        if (!header.equals(SQLITE_HEADER)) throw new Error('案件包中的 case.db 不是有效的 SQLite 数据库');
    } finally {
        await handle.close();
    }

    const db = await openDatabase(dbPath, sqlite3.OPEN_READONLY);
    try {
        const check = await allAsync(db, 'PRAGMA quick_check');
        if (check.length !== 1 || String(Object.values(check[0])[0]) !== 'ok') {
            throw new Error('案件包中的 case.db 已损坏');
        }
    } finally {
        await closeDatabase(db);
    }
}

/**
 * 删除导入副本里的全部触发器和视图。外来库的触发器会在之后的写入（导入、建档）时执行包里写好的 SQL。
 * 本系统只创建 FTS 同步触发器（trig_fts_*），下次导入数据时 ensureTableSchema 会重建，不需要保留包里的版本。
 * 只能对复制到案件目录后的副本调用，不改动用户选择的原文件。
 */
export async function stripUntrustedSchemaObjects(dbPath: string): Promise<string[]> {
    const db = await openDatabase(dbPath, sqlite3.OPEN_READWRITE);
    try {
        const objects = await allAsync(db, "SELECT type, name FROM sqlite_master WHERE type IN ('trigger', 'view')");
        for (const item of objects) {
            const keyword = item.type === 'view' ? 'VIEW' : 'TRIGGER';
            await runAsync(db, `DROP ${keyword} IF EXISTS "${String(item.name).replace(/"/g, '""')}"`);
        }
        return objects.map(item => `${item.type}:${item.name}`);
    } finally {
        await closeDatabase(db);
    }
}

function openDatabase(dbPath: string, mode: number): Promise<sqlite3.Database> {
    return new Promise((resolve, reject) => {
        const opened = new sqlite3.Database(dbPath, mode, error => (error ? reject(error) : resolve(opened)));
    });
}

function runAsync(db: sqlite3.Database, sql: string): Promise<void> {
    return new Promise((resolve, reject) => db.run(sql, error => (error ? reject(error) : resolve())));
}

function closeDatabase(db: sqlite3.Database): Promise<void> {
    return new Promise(resolve => db.close(() => resolve()));
}
