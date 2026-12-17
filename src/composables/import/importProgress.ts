import type { ImportState } from './useImportState'
import type { DataImportProgressEvent } from '../../../electron/common/types'

type ImportProgressRef = ImportState['progress']

const simulatedPercentage = (processed: number) =>
    Math.max(Math.min(99, Math.floor((1 - Math.pow(0.9995, processed)) * 100)), 5)

const phasePercentage: Record<string, number> = {
    hashing: 2,
    initializing: 4,
    rebuilding_index: 99,
}

export const resetImportProgress = (progress: ImportProgressRef) => {
    progress.value.show = true
    progress.value.percentage = 0
    progress.value.imported = 0
    progress.value.total = 0
    progress.value.duplicates = 0
    progress.value.message = '正在初始化导入...'
}

export const setupImportProgressListener = (progress: ImportProgressRef) => {
    resetImportProgress(progress)

    return window.electronAPI.data.onProgress((data: DataImportProgressEvent) => {
        progress.value.imported = data.imported ?? 0
        progress.value.duplicates = data.duplicates ?? 0

        const processed = data.processed ?? (progress.value.imported + progress.value.duplicates)
        const total = data.total ?? 0

        if (total > 0) {
            progress.value.percentage = Math.round((processed / total) * 100)
            progress.value.total = total
            progress.value.message = data.message || `正在导入... (${processed}/${total})`
            return
        }

        if (data.message) {
            progress.value.message = data.message
            progress.value.percentage = typeof data.phase === 'string'
                ? phasePercentage[data.phase] ?? simulatedPercentage(processed)
                : simulatedPercentage(processed)
            return
        }

        progress.value.percentage = simulatedPercentage(processed)
        progress.value.message = `正在处理数据... (已处理: ${processed} 行)`
    })
}
