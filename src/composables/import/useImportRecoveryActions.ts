import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'
import { EntityService } from '@/services/analysis/EntityService'
import type { ImportState } from './useImportState'
import type { DataImportPayload, DataImportRow } from '../../../electron/common/types'
import type { DiscardErrorFilePayload, RetryImportPayload } from './importExecutionTypes'

type ProgressListenerCleanup = (() => void) | undefined
type SetupProgressListener = () => ProgressListenerCleanup
const getErrorMessage = (error: unknown) => error instanceof Error ? error.message : String(error)

export function useImportRecoveryActions(
    state: ImportState,
    setupProgressListener: SetupProgressListener,
) {
    const {
        currentCaseId,
        progress,
        duplicateRows,
        showDuplicateDialog,
        showResultDialog,
        importErrors,
        importedDataTypes,
        showErrorDialog,
        retryLoading,
        rebuildingIndex,
    } = state

    const syncCorrectedBankProfiles = async (dataType: string, importedCount: number) => {
        if (dataType !== 'bank' || importedCount <= 0) return

        const extractFromBank = window.electronAPI?.profile?.extractFromBank
        if (typeof extractFromBank !== 'function') {
            throw new Error('当前版本不支持银行对象增量同步')
        }

        const syncResult = await extractFromBank(currentCaseId.value, 'bank_transactions')
        if (syncResult?.success === false) {
            throw new Error(syncResult.message || '银行对象增量同步失败')
        }

        EntityService.markDataChanged(currentCaseId.value)
    }

    const handleForceRowImport = async () => {
        if (duplicateRows.value.length === 0) return

        const groupsByType: Record<string, DataImportRow[]> = {}
        duplicateRows.value.forEach((row) => {
            const type = row._dataType || 'unknown'
            if (!groupsByType[type]) groupsByType[type] = []
            const { _dataType, _rowNumber, ...cleanRow } = row
            groupsByType[type].push(cleanRow)
        })

        let successCount = 0
        for (const [type, rows] of Object.entries(groupsByType)) {
            try {
                const payload: DataImportPayload = {
                    caseId: currentCaseId.value,
                    dataType: type,
                    data: rows,
                    forceImport: true,
                    overwrite: true,
                    sheetName: '重复数据强制导入',
                }
                const result = await window.electronAPI.data.import(payload)
                if (result.success) successCount += result.importedCount || 0
            } catch (error) {
                logger.error(String(error))
            }
        }

        ElMessage.success(`已强制导入 ${successCount} 条数据`)
        showDuplicateDialog.value = false
        showResultDialog.value = false
        duplicateRows.value = []
    }

    const handleRetryImport = async (payload: RetryImportPayload) => {
        const { originalPath: file, sheetName, dataType, data: correctedData } = payload

        if (!dataType) {
            ElMessage.error('重试失败: 缺少数据类型')
            return
        }

        retryLoading.value = true
        const removeListener = setupProgressListener()

        try {
            const importPayload: DataImportPayload = {
                caseId: currentCaseId.value,
                dataType,
                sourceFile: file,
                sheetName,
                data: correctedData,
                forceImport: true,
                overwrite: true,
            }
            const result = await window.electronAPI.data.import(importPayload)

            if (result.success) {
                let profileSyncError: unknown = null
                try {
                    progress.value.message = '正在同步对象银行卡...'
                    await syncCorrectedBankProfiles(dataType, result.importedCount || 0)
                } catch (error) {
                    profileSyncError = error
                    logger.warn('Corrected bank rows were imported, but profile synchronization failed:', error)
                }

                progress.value.percentage = 100
                progress.value.message = '重试导入完成!'
                setTimeout(() => { progress.value.show = false }, 1000)

                ElMessage.success(`重试成功，导入 ${result.importedCount} 条数据`)
                if (profileSyncError) {
                    ElMessage.warning('流水已导入，但对象银行卡同步失败，请在智能分析中点击刷新对象')
                }
                const errorIndex = importErrors.value.findIndex((error) =>
                    error.file === file && error.sheetName === sheetName,
                )
                if (errorIndex > -1) importErrors.value.splice(errorIndex, 1)

                if (importErrors.value.length === 0) {
                    showErrorDialog.value = false
                }
            } else {
                progress.value.show = false
                ElMessage.error('重试失败: ' + result.message)
            }
        } catch (error: unknown) {
            progress.value.show = false
            ElMessage.error('重试异常: ' + getErrorMessage(error))
        } finally {
            retryLoading.value = false
            removeListener?.()
        }
    }

    const rebuildIndex = async () => {
        rebuildingIndex.value = true
        try {
            let count = 0
            for (const type of importedDataTypes.value) {
                await window.electronAPI.data.rebuildIndex(currentCaseId.value, type)
                count += 1
            }
            ElMessage.success(`已完成 ${count} 个数据类型的索引重建`)
        } catch (error: unknown) {
            ElMessage.error('索引重建失败: ' + getErrorMessage(error))
        } finally {
            rebuildingIndex.value = false
        }
    }

    const handleDiscardErrorFile = ({ originalPath, sheetName }: DiscardErrorFilePayload) => {
        const errorIndex = importErrors.value.findIndex((error) =>
            error.file === originalPath && error.sheetName === sheetName,
        )
        if (errorIndex > -1) importErrors.value.splice(errorIndex, 1)
        if (importErrors.value.length === 0) {
            showErrorDialog.value = false
        }
    }

    const handleDiscardRemainingErrors = () => {
        importErrors.value = []
        showErrorDialog.value = false
    }

    const closeResultDialog = () => {
        showResultDialog.value = false
        progress.value.show = false
        if (importErrors.value.length > 0) {
            showErrorDialog.value = true
        }
    }

    return {
        handleForceRowImport,
        handleRetryImport,
        handleDiscardErrorFile,
        handleDiscardRemainingErrors,
        rebuildIndex,
        closeResultDialog,
    }
}
