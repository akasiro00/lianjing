/**
 * @file caseFileUtils.ts
 * @description 案件文件操作工具函数（文件完整性校验、打包、清单生成）
 * @author xq (从 case.ts 中提取)
 */

import path from 'path';
import fs from 'fs/promises';
import fsSync from 'fs';
import crypto from 'crypto';
// @ts-ignore
import archiver from 'archiver';

/**
 * 检查文件/目录是否存在
 */
export async function fileExists(filePath: string): Promise<boolean> {
    try {
        await fs.access(filePath);
        return true;
    } catch {
        return false;
    }
}

/**
 * 创建文件清单（遍历目录，计算每个文件的 SHA256 哈希）
 */
export async function createFileManifest(directory: string): Promise<any> {
    const manifest: any = { files: {}, created: new Date().toISOString() };

    async function scanDirectory(dir: string, baseDir: string = dir) {
        const files = await fs.readdir(dir);
        for (const file of files) {
            const filePath = path.join(dir, file);
            const stat = await fs.stat(filePath);
            if (stat.isDirectory()) {
                await scanDirectory(filePath, baseDir);
            } else {
                const relativePath = path.relative(baseDir, filePath);
                const fileHash = await calculateFileHash(filePath);
                manifest.files[relativePath] = {
                    size: stat.size,
                    hash: fileHash,
                    modified: stat.mtime.toISOString()
                };
            }
        }
    }

    await scanDirectory(directory);
    return manifest;
}

/**
 * 计算文件 SHA256 哈希
 */
export async function calculateFileHash(filePath: string): Promise<string> {
    const hash = crypto.createHash('sha256');
    const stream = fsSync.createReadStream(filePath);

    return new Promise((resolve, reject) => {
        stream.on('data', data => hash.update(data));
        stream.on('end', () => resolve(hash.digest('hex')));
        stream.on('error', reject);
    });
}

/**
 * 将目录打包为 ZIP 文件
 */
export async function createCasePackage(sourceDir: string, outputPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
        const output = fsSync.createWriteStream(outputPath);
        const archive = archiver('zip', { zlib: { level: 9 } });

        output.on('close', () => resolve());
        archive.on('error', reject);
        archive.pipe(output);
        archive.directory(sourceDir, false);
        archive.finalize();
    });
}

/**
 * 校验文件完整性（对比清单中的哈希值）
 */
export async function verifyFileIntegrity(directory: string, manifest: any): Promise<boolean> {
    try {
        for (const [relativePath, fileInfo] of Object.entries(manifest.files) as any) {
            const filePath = path.join(directory, relativePath);
            if (!(await fileExists(filePath))) return false;
            const currentHash = await calculateFileHash(filePath);
            if (currentHash !== fileInfo.hash) return false;
        }
        return true;
    } catch {
        return false;
    }
}
