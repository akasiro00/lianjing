/**
 * @file decryptCore.ts
 * @description 纯函数 Excel 加密检测与解密核心（无 Electron / DB 依赖，供 Worker 与单元测试复用）
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const officeCrypto = require('officecrypto-tool');

const OLE2_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

/** 部分旧系统导出的 .xls 会使用 Excel 隐式默认密码 */
export const BUILTIN_EXCEL_DEFAULT_PASSWORD = 'VelvetSweatshop';

export type PasswordCandidateSource = 'manual' | 'session' | 'batch' | 'builtin' | 'stored';

export interface PasswordCandidate {
    password: string;
    id?: number;
    name?: string;
    source: PasswordCandidateSource;
}

export interface DecryptedBufferResult {
    decryptedBuffer: Buffer | null;
    matched?: PasswordCandidate;
    detectedExt?: '.xlsx' | '.xls';
    triedCount: number;
    unsupportedReason?: string;
}

export interface DecryptToTempResult {
    encrypted: boolean;
    readablePath?: string;
    cleanupDir?: string;
    matched?: PasswordCandidate;
    detectedExt?: '.xlsx' | '.xls';
    triedCount: number;
    unsupportedReason?: string;
}

/**
 * 仅读取前 8 字节判断是否为 OLE2 复合文档（加密 xlsx 与所有 xls 均为 OLE2 头）。
 * 普通未加密 xlsx (ZIP) / csv / json / txt 会直接返回 false，零全文件读取开销。
 */
export function hasOle2Header(filePath: string): boolean {
    let fd: number | null = null;
    try {
        fd = fs.openSync(filePath, 'r');
        const header = Buffer.alloc(8);
        const bytesRead = fs.readSync(fd, header, 0, 8, 0);
        return bytesRead >= 8 && header.subarray(0, 8).equals(OLE2_MAGIC);
    } catch {
        return false;
    } finally {
        if (fd !== null) {
            try {
                fs.closeSync(fd);
            } catch {
                // ignore
            }
        }
    }
}

export function detectDecryptedExcelExt(buffer: Buffer, fallbackPath: string): '.xlsx' | '.xls' {
    if (buffer.length >= 4 && buffer.subarray(0, 4).equals(ZIP_MAGIC)) {
        return '.xlsx';
    }
    if (buffer.length >= 8 && buffer.subarray(0, 8).equals(OLE2_MAGIC)) {
        return '.xls';
    }
    const rawExt = path.extname(fallbackPath).toLowerCase();
    return rawExt === '.xls' ? '.xls' : '.xlsx';
}

export function deduplicateCandidates(candidates: PasswordCandidate[]): PasswordCandidate[] {
    const seen = new Set<string>();
    const result: PasswordCandidate[] = [];
    for (const item of candidates) {
        if (!item || typeof item.password !== 'string' || !item.password) continue;
        if (seen.has(item.password)) continue;
        seen.add(item.password);
        result.push(item);
    }
    return result;
}

export function buildTempFileName(originalPath: string, detectedExt: '.xlsx' | '.xls'): string {
    const baseName = path.basename(originalPath);
    const currentExt = path.extname(baseName).toLowerCase();
    if (currentExt === detectedExt) {
        return baseName;
    }
    if (!currentExt) {
        return `${baseName}${detectedExt}`;
    }
    const stem = baseName.slice(0, -currentExt.length) || 'decrypted';
    return `${stem}${detectedExt}`;
}

export function isEncryptedBuffer(buffer: Buffer): boolean {
    if (buffer.length < 8 || !buffer.subarray(0, 8).equals(OLE2_MAGIC)) {
        return false;
    }
    try {
        return Boolean(officeCrypto.isEncrypted(buffer));
    } catch {
        return false;
    }
}

export async function decryptExcelBufferWithCandidates(
    fileBuffer: Buffer,
    rawCandidates: PasswordCandidate[],
    fallbackPath: string,
    onAttempt?: (current: number, total: number) => void,
): Promise<DecryptedBufferResult> {
    const candidates = deduplicateCandidates(rawCandidates);
    let triedCount = 0;

    for (let i = 0; i < candidates.length; i++) {
        const candidate = candidates[i];
        triedCount++;
        onAttempt?.(i + 1, candidates.length);
        try {
            const rawDecrypted: unknown = await officeCrypto.decrypt(fileBuffer, {
                password: candidate.password,
            });
            const decrypted = Buffer.isBuffer(rawDecrypted)
                ? rawDecrypted
                : ArrayBuffer.isView(rawDecrypted)
                    ? Buffer.from(rawDecrypted.buffer, rawDecrypted.byteOffset, rawDecrypted.byteLength)
                    : null;
            if (decrypted && decrypted.length > 0) {
                return {
                    decryptedBuffer: decrypted,
                    matched: candidate,
                    detectedExt: detectDecryptedExcelExt(decrypted, fallbackPath),
                    triedCount,
                };
            }
        } catch (error: any) {
            const msg = String(error?.message || '');
            if (/unsupported encryption/i.test(msg)) {
                return {
                    decryptedBuffer: null,
                    triedCount,
                    unsupportedReason: '当前文档使用了暂不支持的加密算法',
                };
            }
            // 密码错误，继续尝试下一条候选密码
        }
    }

    return {
        decryptedBuffer: null,
        triedCount,
    };
}

export async function decryptExcelFileToTemp(
    filePath: string,
    tempRootDir: string,
    candidates: PasswordCandidate[],
    onAttempt?: (current: number, total: number) => void,
): Promise<DecryptToTempResult> {
    if (!hasOle2Header(filePath)) {
        return { encrypted: false, readablePath: filePath, triedCount: 0 };
    }

    const fileBuffer = await fs.promises.readFile(filePath);
    if (!isEncryptedBuffer(fileBuffer)) {
        return { encrypted: false, readablePath: filePath, triedCount: 0 };
    }

    const result = await decryptExcelBufferWithCandidates(
        fileBuffer,
        candidates,
        filePath,
        onAttempt,
    );

    if (!result.decryptedBuffer || !result.matched || !result.detectedExt) {
        return {
            encrypted: true,
            triedCount: result.triedCount,
            unsupportedReason: result.unsupportedReason,
        };
    }

    const cleanupDir = path.join(tempRootDir, crypto.randomUUID());
    await fs.promises.mkdir(cleanupDir, { recursive: true, mode: 0o700 });
    const tempFileName = buildTempFileName(filePath, result.detectedExt);
    const readablePath = path.join(cleanupDir, tempFileName);
    try {
        await fs.promises.writeFile(readablePath, result.decryptedBuffer, { mode: 0o600 });
    } catch (error) {
        await fs.promises.rm(cleanupDir, { recursive: true, force: true }).catch(() => {});
        throw error;
    }

    return {
        encrypted: true,
        readablePath,
        cleanupDir,
        matched: result.matched,
        detectedExt: result.detectedExt,
        triedCount: result.triedCount,
    };
}
