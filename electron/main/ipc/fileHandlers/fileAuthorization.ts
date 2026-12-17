import fs from 'fs';
import path from 'path';
import * as logger from '../../utils/logger';

const authorizedFiles = new Set<string>();
const authorizedDirectories = new Set<string>();

function normalizeUserPath(filePath: string): string {
    if (typeof filePath !== 'string' || !filePath.trim()) {
        throw new Error('Invalid file path');
    }
    return resolveRealPath(path.resolve(filePath));
}

/**
 * 解析符号链接和 junction 后的真实路径。授权和校验两边都按真实路径比较，
 * 否则授权目录里的一个 junction 就能把读写带到授权范围之外。
 * 目标文件可能还不存在（保存对话框选的新文件），此时解析最近一级已存在的上级目录，再拼回剩余部分。
 */
function resolveRealPath(resolved: string): string {
    const remainder: string[] = [];
    let current = resolved;
    while (true) {
        try {
            const real = fs.realpathSync.native(current);
            return remainder.length ? path.join(real, ...remainder.reverse()) : real;
        } catch {
            const parent = path.dirname(current);
            if (parent === current) return resolved;
            remainder.push(path.basename(current));
            current = parent;
        }
    }
}

function isPathInside(childPath: string, parentPath: string): boolean {
    const relative = path.relative(parentPath, childPath);
    return relative === '' || (!!relative && !relative.startsWith('..') && !path.isAbsolute(relative));
}

export function authorizeFile(filePath?: string | null): void {
    if (!filePath) return;
    authorizedFiles.add(normalizeUserPath(filePath));
}

export function authorizeFiles(filePaths?: string[]): void {
    if (!Array.isArray(filePaths)) return;
    filePaths.forEach(authorizeFile);
}

export function authorizeDirectory(dirPath?: string | null): void {
    if (!dirPath) return;
    authorizedDirectories.add(normalizeUserPath(dirPath));
}

export function assertAuthorizedPath(filePath: string, operation: 'read' | 'write'): string {
    const normalized = normalizeUserPath(filePath);
    const isAuthorizedFile = authorizedFiles.has(normalized);
    const isAuthorizedDirectoryChild = Array.from(authorizedDirectories).some(dir => isPathInside(normalized, dir));

    if (!isAuthorizedFile && !isAuthorizedDirectoryChild) {
        logger.warn(`[FileIPC] Blocked unauthorized ${operation}`, { filePath: normalized });
        throw new Error('未授权的文件路径，请先通过文件选择对话框选择目标文件或目录');
    }

    return normalized;
}
