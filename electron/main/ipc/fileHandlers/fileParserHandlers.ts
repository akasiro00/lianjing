import path from 'path';
import { ipcMain } from 'electron';
import { FileParserService } from '../../services/FileParserService';
import { DocumentPasswordService } from '../../services/DocumentPasswordService';
import { PASSWORD_REQUIRED_CODE } from '../../services/ExcelDecryptionService';
import type { PasswordCandidate } from '../../services/excel-decryption/decryptCore';
import * as logger from '../../utils/logger';
import { assertAuthorizedPath } from './fileAuthorization';

export function registerFileParserHandlers(): void {
    ipcMain.handle('inspect-files', async (event, filePaths: string[]) => {
        const results: any[] = [];
        const batchPreferredPasswords: PasswordCandidate[] = [];
        logger.info(`[Inspector] Start scanning`, { count: filePaths.length });

        const sendProgress = (payload: {
            filePath: string;
            fileName: string;
            current: number;
            total: number;
            fileIndex: number;
            fileTotal: number;
        }) => {
            if (!event.sender.isDestroyed()) {
                event.sender.send('file-decrypt-progress', payload);
            }
        };

        for (let i = 0; i < filePaths.length; i++) {
            const filePath = filePaths[i];
            const safePath = assertAuthorizedPath(filePath, 'read');
            const res = await FileParserService.inspect(safePath, {
                batchPreferredPasswords,
                onDecryptProgress: (progress) => {
                    sendProgress({
                        ...progress,
                        fileIndex: i + 1,
                        fileTotal: filePaths.length,
                    });
                },
                onPasswordMatched: (candidate) => {
                    // 将本批次最新命中的密码置顶，加速同银行多文件自动解密
                    const idx = batchPreferredPasswords.findIndex(
                        (item) => item.password === candidate.password,
                    );
                    if (idx >= 0) {
                        batchPreferredPasswords.splice(idx, 1);
                    }
                    batchPreferredPasswords.unshift(candidate);
                },
            });
            results.push(...res);
        }
        return results;
    });

    ipcMain.handle(
        'unlock-files',
        async (
            event,
            payload: {
                filePaths: string[];
                password: string;
                saveToVault?: boolean;
                passwordName?: string;
            },
        ) => {
            const filePaths = Array.isArray(payload?.filePaths) ? payload.filePaths : [];
            const password = String(payload?.password ?? '');
            const saveToVault = Boolean(payload?.saveToVault);
            const passwordName = String(payload?.passwordName ?? '').trim();

            if (!password) {
                return {
                    success: false,
                    error: '请输入文档密码',
                    sheets: [],
                    unlockedFiles: [],
                    remainingFiles: filePaths.map((fp) => ({
                        filePath: fp,
                        fileName: path.basename(fp),
                    })),
                };
            }
            if (password.length > 255) {
                return {
                    success: false,
                    error: '密码长度不能超过 255 个字符',
                    sheets: [],
                    unlockedFiles: [],
                    remainingFiles: filePaths.map((fp) => ({
                        filePath: fp,
                        fileName: path.basename(fp),
                    })),
                };
            }

            const sheets: any[] = [];
            const unlockedFiles: string[] = [];
            const remainingFiles: Array<{ filePath: string; fileName: string }> = [];

            for (let i = 0; i < filePaths.length; i++) {
                const rawPath = filePaths[i];
                const safePath = assertAuthorizedPath(rawPath, 'read');
                const res = await FileParserService.inspect(safePath, {
                    manualPassword: password,
                    skipStoredPasswords: true,
                    onDecryptProgress: (progress) => {
                        if (!event.sender.isDestroyed()) {
                            event.sender.send('file-decrypt-progress', {
                                ...progress,
                                fileIndex: i + 1,
                                fileTotal: filePaths.length,
                            });
                        }
                    },
                });

                const stillLocked = res.some((item) => item.errorCode === PASSWORD_REQUIRED_CODE);
                if (stillLocked) {
                    remainingFiles.push({
                        filePath: safePath,
                        fileName: path.basename(safePath),
                    });
                } else {
                    unlockedFiles.push(safePath);
                    sheets.push(...res);
                }
            }

            let savedToVault = false;
            let savedPasswordCreated = false;
            if (unlockedFiles.length > 0 && saveToVault) {
                try {
                    const { record, created } = await DocumentPasswordService.saveIfNotExists({
                        name: passwordName || '导入时保存的密码',
                        password,
                    });
                    await DocumentPasswordService.recordMatch(record.id);
                    savedToVault = true;
                    savedPasswordCreated = created;
                } catch (error: any) {
                    logger.warn('[Inspector] Failed to save password to vault', {
                        error: error?.message,
                    });
                }
            }

            return {
                success: unlockedFiles.length > 0,
                sheets,
                unlockedFiles,
                remainingFiles,
                savedToVault,
                savedPasswordCreated,
            };
        },
    );

    ipcMain.handle('parse-file', async (_event, { filePath, options }) => {
        const safePath = assertAuthorizedPath(filePath, 'read');
        return await FileParserService.parseFull(safePath, options);
    });

    ipcMain.handle('export-data', async (_event, { data, filePath, dataType }) => {
        const safePath = assertAuthorizedPath(filePath, 'write');
        return await FileParserService.exportData(safePath, data, dataType);
    });
}
