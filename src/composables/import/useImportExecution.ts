import { ElMessage, ElMessageBox } from 'element-plus'
import { logger } from '@/utils/logger'
import type { ImportState } from './useImportState'
import { setupImportProgressListener } from './importProgress'
import {
    buildImportResultSummary,
    buildSingleImportPayload,
    cloneForIpc,
    collectDuplicateRows,
    createInitialImportStats,
    findImportedGroupKey,
    hasImportDataType,
    normalizeImportConfigs,
} from './importResultSummary'
import { useImportRecoveryActions } from './useImportRecoveryActions'
import type { ImportExecutionPayload, ImportFileConfig } from './importExecutionTypes'
import type { DataImportPayload, DataImportResult } from '../../../electron/common/types'

const getErrorMessage = (error: unknown) => error instanceof Error ? error.message : String(error)

export function useImportExecution(state: ImportState, removeGroup: (key: string) => void) {
    const {
        groups, importing, progress,
        duplicateRows, duplicateColumns,
        showResultDialog, showErrorDialog, importResultSummary, importedDataTypes,
        importErrors
    } = state;

    const setupProgressListener = () => setupImportProgressListener(progress)
    const recoveryActions = useImportRecoveryActions(state, setupProgressListener)

    const executeSingleImport = async (
        payload: ImportExecutionPayload,
        config: ImportFileConfig,
        stats: ReturnType<typeof createInitialImportStats>,
    ) => {
        progress.value.message = `正在准备导入: ${config.sheetName || '文件'}...`;

        if (!hasImportDataType(config)) {
            stats.errors.push({ file: config.filePath, error: '未选择数据类型' });
            return;
        }

        const singlePayload = buildSingleImportPayload(payload.caseId, config);
        let cleanPayload: DataImportPayload = cloneForIpc(singlePayload);

        try {
            let result: DataImportResult = await window.electronAPI.data.import(cleanPayload);

            if (!result.success && result.needConfirm) {
                try {
                    await ElMessageBox.confirm(
                        result.message || '文件已存在，是否覆盖更新旧数据？',
                        '重复文件确认',
                        { confirmButtonText: '覆盖更新', cancelButtonText: '跳过', type: 'warning' }
                    );
                    cleanPayload = cloneForIpc({
                        ...singlePayload,
                        forceImport: true,
                        overwrite: true,
                    });
                    result = await window.electronAPI.data.import(cleanPayload);
                } catch (ignore) {
                    stats.skippedFiles.push(config.filePath);
                    return;
                }
            }

            const validationErrors = result.validationErrors || [];
            if (!result.success && validationErrors.length === 0) {
                stats.errors.push({ file: config.filePath, error: result.message || '导入失败' });
                return;
            }

            stats.totalImported += result.importedCount || 0;
            stats.totalDuplicates += result.duplicateCount || 0;
            importedDataTypes.value.add(config.dataType);

            if (validationErrors.length) {
                importErrors.value.push({
                    file: config.filePath,
                    sheetName: config.sheetName,
                    dataType: config.dataType,
                    importedCount: result.importedCount || 0,
                    errors: validationErrors
                });
            }

            duplicateColumns.value = collectDuplicateRows(
                result,
                config,
                duplicateRows.value,
                duplicateColumns.value,
            );

            if (result.skippedReasons?.length) {
                stats.skippedReasons.push(...result.skippedReasons);
            }
            if (result.notices?.length) {
                const fileName = String(config.filePath || '').split(/[\\/]/).pop() || config.filePath;
                (stats.notices ||= []).push(...result.notices.map(notice => `${fileName}：${notice}`));
            }

            progress.value.imported = stats.totalImported;
            progress.value.duplicates = stats.totalDuplicates;

            const keyToRemove = findImportedGroupKey(groups.value, config);
            if (keyToRemove) removeGroup(keyToRemove);
        } catch (err: unknown) {
            stats.errors.push({ file: config.filePath, error: getErrorMessage(err) });
        }
    }

    const executeImport = async (payload: ImportExecutionPayload) => {
        importing.value = true;
        duplicateRows.value = [];
        duplicateColumns.value = [];
        importedDataTypes.value.clear();
        importResultSummary.value = { message: '', details: '', type: 'success' };
        importErrors.value = [];

        const removeListener = setupProgressListener();

        try {
            const fileConfigs = normalizeImportConfigs(payload);
            const stats = createInitialImportStats();

            for (const config of fileConfigs) {
                await executeSingleImport(payload, config, stats);
            }

            progress.value.percentage = 100;
            progress.value.message = '导入完成!';

            importResultSummary.value = buildImportResultSummary({
                ...stats,
                validationErrorCount: importErrors.value.length,
            });

            progress.value.show = false;
            const shouldOpenCorrectionDirectly =
                importErrors.value.length > 0
                && stats.totalImported === 0
                && stats.totalDuplicates === 0
                && stats.errors.length === 0;

            showErrorDialog.value = shouldOpenCorrectionDirectly;
            showResultDialog.value = !shouldOpenCorrectionDirectly;

        } catch (error: unknown) {
            logger.error('Import error:', error);
            progress.value.show = false;
            ElMessage.error('导入发生错误: ' + getErrorMessage(error));
        } finally {
            importing.value = false;
            if (removeListener) removeListener();
        }
    }

    return {
        setupProgressListener,
        executeImport,
        ...recoveryActions,
    }
}
