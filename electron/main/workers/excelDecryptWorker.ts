/**
 * @file excelDecryptWorker.ts
 * @description 后台解密 Worker：在独立线程中执行高 CPU 消耗的 Excel 密钥派生与解密，避免阻塞主进程事件循环
 */

import { parentPort } from 'worker_threads';
import {
    decryptExcelFileToTemp,
    type PasswordCandidate,
} from '../services/excel-decryption/decryptCore';

interface DecryptWorkerRequest {
    taskId: string;
    filePath: string;
    tempRootDir: string;
    candidates: PasswordCandidate[];
}

if (parentPort) {
    parentPort.on('message', async (message: DecryptWorkerRequest) => {
        const { taskId, filePath, tempRootDir, candidates } = message;
        try {
            const result = await decryptExcelFileToTemp(
                filePath,
                tempRootDir,
                candidates,
                (current, total) => {
                    parentPort?.postMessage({
                        type: 'progress',
                        taskId,
                        current,
                        total,
                    });
                },
            );
            parentPort?.postMessage({
                type: 'result',
                taskId,
                result,
            });
        } catch (error: any) {
            parentPort?.postMessage({
                type: 'error',
                taskId,
                error: error?.message || String(error),
            });
        }
    });
}
