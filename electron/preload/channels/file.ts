/**
 * @file channels/file.ts
 * @description 文件操作 IPC 通道和 API 定义
 */

import { webUtils } from 'electron';
import type { IpcSubscription, SecureInvoke } from '../types';

export const channels = {
    'select-save-file': true,
    'select-directory': true,
    'read-text-file': true,
    'write-text-file': true,
    'parse-file': true,
    'inspect-files': true,
    'unlock-files': true,
    'file-decrypt-progress': true,
    'select-export-path': true,
    'select-import-file': true,
} as const;

export function createApi(secureInvoke: SecureInvoke, ipc: IpcSubscription) {
    return {
        file: {
            selectExportPath: () => secureInvoke('select-export-path'),
            selectImportFile: (options: any) => secureInvoke('select-import-file', options),
            selectSaveFile: (options: any) => secureInvoke('select-save-file', options),
            selectDirectory: (options: any) => secureInvoke('select-directory', options),
            readText: (filePath: any) => secureInvoke('read-text-file', filePath),
            writeTextFile: (params: any) => secureInvoke('write-text-file', params),
            getPathForFile: (file: File) => webUtils.getPathForFile(file),
            parse: (filePath: any, dataType: any, options: any) => secureInvoke('parse-file', { filePath, dataType, options }),
            inspectFiles: (filePaths: any) => secureInvoke('inspect-files', filePaths),
            unlockFiles: (payload: {
                filePaths: string[];
                password: string;
                saveToVault?: boolean;
                passwordName?: string;
            }) => secureInvoke('unlock-files', payload),
            onDecryptProgress: (callback: (data: {
                filePath: string;
                fileName: string;
                current: number;
                total: number;
                fileIndex: number;
                fileTotal: number;
            }) => void) => {
                const subscription = (_event: any, data: any) => callback(data);
                ipc.on('file-decrypt-progress', subscription);
                return () => ipc.removeListener('file-decrypt-progress', subscription);
            },
        },
    };
}
