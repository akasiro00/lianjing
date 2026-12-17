import fs from 'fs-extra';
import path from 'path';
import type AdmZip from 'adm-zip';

export interface ConfigPackageManifestFile {
    path: string;
    hash: string;
}

export interface ConfigPackageManifest {
    version: string;
    createdAt: string;
    files: ConfigPackageManifestFile[];
}

export function isPathInside(parentDir: string, targetPath: string): boolean {
    const parent = path.resolve(parentDir);
    const target = path.resolve(targetPath);
    const relative = path.relative(parent, target);
    return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

export function normalizePackageEntryPath(entryPath: string): string {
    const rawPath = String(entryPath || '').trim();
    if (!rawPath || rawPath.includes('\0')) {
        throw new Error(`非法配置包路径: ${entryPath}`);
    }

    const posixPath = rawPath.replace(/\\/g, '/');
    if (
        path.isAbsolute(rawPath)
        || path.win32.isAbsolute(rawPath)
        || path.posix.isAbsolute(posixPath)
        || /^[a-zA-Z]:/.test(rawPath)
    ) {
        throw new Error(`非法配置包路径: ${entryPath}`);
    }

    const withoutTrailingSlash = posixPath.replace(/\/+$/, '');
    const parts = withoutTrailingSlash.split('/');
    if (parts.some(part => !part || part === '.' || part === '..')) {
        throw new Error(`非法配置包路径: ${entryPath}`);
    }

    const normalized = path.posix.normalize(withoutTrailingSlash);
    if (normalized === '.' || normalized === '..' || normalized.startsWith('../')) {
        throw new Error(`非法配置包路径: ${entryPath}`);
    }

    return normalized;
}

export function resolvePackageEntryPath(baseDir: string, entryPath: string): string {
    const normalizedPath = normalizePackageEntryPath(entryPath);
    const targetPath = path.resolve(baseDir, ...normalizedPath.split('/'));

    if (!isPathInside(baseDir, targetPath)) {
        throw new Error(`非法配置包路径: ${entryPath}`);
    }

    return targetPath;
}

export function assertSafePackageManifest(manifest: any): ConfigPackageManifest {
    if (!manifest || typeof manifest !== 'object' || !Array.isArray(manifest.files)) {
        throw new Error('配置包 manifest 格式错误');
    }

    for (const file of manifest.files) {
        if (!file || typeof file.path !== 'string' || typeof file.hash !== 'string') {
            throw new Error('配置包 manifest 文件记录格式错误');
        }
        normalizePackageEntryPath(file.path);
        if (!/^[a-f0-9]{64}$/i.test(file.hash)) {
            throw new Error(`配置包 manifest 哈希格式错误: ${file.path}`);
        }
    }

    return manifest as ConfigPackageManifest;
}

// zip bomb 防护：条目数与声明的解压后总大小上限（声明值可伪造，写入时还会按实际字节复核）
const MAX_ZIP_ENTRIES = 4_096;
const MAX_ZIP_UNCOMPRESSED_BYTES = 500 * 1024 * 1024;

export async function extractZipSafely(zip: AdmZip, targetDir: string): Promise<void> {
    const rawEntries = zip.getEntries();
    if (rawEntries.length > MAX_ZIP_ENTRIES) {
        throw new Error(`配置包条目数量不能超过 ${MAX_ZIP_ENTRIES}`);
    }
    let declaredTotal = 0;
    for (const entry of rawEntries) {
        declaredTotal += Number(entry.header?.size || 0);
        if (declaredTotal > MAX_ZIP_UNCOMPRESSED_BYTES) {
            throw new Error('配置包解压后总大小超过安全上限');
        }
    }

    const entries = rawEntries.map(entry => ({
        entry,
        targetPath: resolvePackageEntryPath(targetDir, entry.entryName),
    }));

    await fs.ensureDir(targetDir);

    let writtenBytes = 0;
    for (const { entry, targetPath } of entries) {
        if (entry.isDirectory) {
            await fs.ensureDir(targetPath);
            continue;
        }

        const data = entry.getData();
        writtenBytes += data.length;
        if (writtenBytes > MAX_ZIP_UNCOMPRESSED_BYTES) {
            throw new Error('配置包解压后总大小超过安全上限');
        }
        await fs.ensureDir(path.dirname(targetPath));
        await fs.writeFile(targetPath, data);
    }
}
