/**
 * @file useFileProcessor.ts
 * @description 文件处理组合式函数，处理文件选择、分块读取与解密进度反馈
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { ref } from 'vue';
import { ElMessage } from 'element-plus';
import { logger } from '@/utils/logger';

export interface FileReadingProgress {
    current: number;
    total: number;
    statusText?: string;
}

export function useFileProcessor() {
    const selectingFile = ref(false);
    const isReadingFiles = ref(false);
    const loading = ref(false);
    const readingProgress = ref<FileReadingProgress>({ current: 0, total: 0, statusText: '' });

    const triggerAddFiles = async (callback: (filePaths: string[]) => void) => {
        if (selectingFile.value) return;
        selectingFile.value = true;

        if (!window.electronAPI) {
            selectingFile.value = false;
            return;
        }

        try {
            const result = await window.electronAPI.file.selectImportFile({
                title: `添加文件`,
                filters: [
                    { name: '数据表格', extensions: ['xlsx', 'xls', 'csv'] },
                    { name: '所有文件', extensions: ['*'] }
                ]
            }) as any;

            if (result && !result.canceled && result.filePaths && result.filePaths.length > 0) {
                callback(result.filePaths);
            }
        } catch (error: any) {
            logger.error(error);
            ElMessage.error('选择文件失败: ' + error.message);
        } finally {
            selectingFile.value = false;
        }
    };

    const readFilesChunked = async (filePaths: string[]) => {
        loading.value = true;
        isReadingFiles.value = true;
        readingProgress.value = { current: 0, total: filePaths.length, statusText: '' };

        const rawSheets: any[] = [];
        const chunkSize = 5;

        const unsubscribeProgress = (window.electronAPI?.file as any)?.onDecryptProgress?.(
            (progress: { fileName: string; current: number; total: number }) => {
                readingProgress.value.statusText = `正在尝试解密 ${progress.fileName}（第 ${progress.current}/${progress.total} 个密码）`;
            },
        );

        try {
            for (let i = 0; i < filePaths.length; i += chunkSize) {
                const chunk = filePaths.slice(i, i + chunkSize);
                try {
                    const chunkResults = await window.electronAPI.file.inspectFiles(chunk);
                    if (Array.isArray(chunkResults)) {
                        rawSheets.push(...chunkResults);
                    } else if (chunkResults && chunkResults.success && Array.isArray(chunkResults.data)) {
                        rawSheets.push(...chunkResults.data);
                    }
                } catch (chunkError: any) {
                    logger.error(chunkError);
                    ElMessage.error(`部分文件解析失败: ${chunkError?.message || '未知错误'}`);
                }

                readingProgress.value.current += chunk.length;
                readingProgress.value.current = Math.min(readingProgress.value.current, readingProgress.value.total);
                readingProgress.value.statusText = '';

                // 让出 UI 线程
                await new Promise(resolve => setTimeout(resolve, 10));
            }
            return rawSheets;
        } finally {
            if (typeof unsubscribeProgress === 'function') {
                unsubscribeProgress();
            }
            readingProgress.value.statusText = '';
            loading.value = false;
            isReadingFiles.value = false;
        }
    };

    return {
        selectingFile,
        isReadingFiles,
        loading,
        readingProgress,
        triggerAddFiles,
        readFilesChunked
    };
}
