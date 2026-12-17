import type { Group } from './useImportState'
import type {
    DataImportPayload,
    DataImportResult,
} from '../../../electron/common/types'
import type {
    DuplicateImportRow,
    ImportExecutionPayload,
    ImportExecutionStats,
    ImportFileConfig,
    ImportResultSummaryInput,
    ReadyImportFileConfig,
} from './importExecutionTypes'

export const createInitialImportStats = (): ImportExecutionStats => ({
    totalImported: 0,
    totalDuplicates: 0,
    errors: [],
    skippedFiles: [],
    skippedReasons: [],
    notices: [],
})

export const cloneForIpc = <T>(payload: T): T => JSON.parse(JSON.stringify(payload))

export const normalizeImportConfigs = (payload: ImportExecutionPayload) =>
    payload.data ? payload.data : [payload as ImportFileConfig]

export const hasImportDataType = (config: ImportFileConfig): config is ReadyImportFileConfig =>
    typeof config.dataType === 'string' && config.dataType.length > 0

export const buildSingleImportPayload = (
    caseId: number | string,
    config: ReadyImportFileConfig,
): DataImportPayload => ({
    caseId,
    dataType: config.dataType,
    adapterId: config.adapterId,
    sourceFile: config.filePath,
    mapping: config.mapping,
    columnSplits: config.columnSplits,
    debitCreditMappings: config.debitCreditMappings,
    data: null,
    sheetName: config.sheetName,
    customValues: config.customValues,
})

export const findImportedGroupKey = (
    groups: Record<string, Group>,
    config: ImportFileConfig,
) => Object.keys(groups).find((key) => {
    const group = groups[key]
    return group.filePath === config.filePath && group.sheetName === config.sheetName
})

export const collectDuplicateRows = (
    result: DataImportResult,
    config: ReadyImportFileConfig,
    duplicateRows: DuplicateImportRow[],
    duplicateColumns: string[],
) => {
    if (!result.duplicateDetails?.length) return duplicateColumns

    const detailedRows: DuplicateImportRow[] = result.duplicateDetails.map((row) => ({
        ...row,
        _dataType: config.dataType,
    }))
    duplicateRows.push(...detailedRows)

    if (duplicateColumns.length > 0 || detailedRows.length === 0) {
        return duplicateColumns
    }

    const sample = detailedRows[0]
    return Object.keys(sample).filter((key) =>
        !['_dataType', '_rowNumber', 'row_hash', 'case_id', 'extra_data'].includes(key),
    )
}

export const buildImportResultSummary = ({
    totalImported,
    totalDuplicates,
    errors,
    skippedFiles,
    skippedReasons,
    notices = [],
    validationErrorCount,
}: ImportResultSummaryInput) => {
    let message = `导入成功: ${totalImported} 条数据`
    if (skippedFiles.length > 0) message += `，${skippedFiles.length} 个文件已跳过`
    if (errors.length > 0) message += `，${errors.length} 个文件导入失败`
    if (totalDuplicates > 0) message += `，${totalDuplicates} 条重复数据已忽略`

    const hasWarnings = validationErrorCount > 0 || skippedReasons.length > 0 || errors.length > 0 || notices.length > 0

    return {
        message,
        details: hasWarnings ? `
    WARNINGS:
    ${validationErrorCount > 0 ? `- ${validationErrorCount} 个文件存在数据校验错误` : ''}
    ${skippedReasons.length > 0 ? `- 跳过原因: ${[...new Set(skippedReasons)].join('; ')}` : ''}
    ${errors.length > 0 ? `- 失败文件: ${errors.map((error) => error.file).join('; ')}` : ''}
    ${notices.map((notice) => `- ${notice}`).join('\n    ')}
    ` : `提示：为提高导入速度，自动画像生成已关闭。\n请前往【智能分析】页面点击“生成/刷新画像”以提取实体关系。`,
        type: (errors.length > 0 || validationErrorCount > 0 || notices.length > 0) ? 'warning' as const : 'success' as const,
    }
}
