import type {
    DataImportColumnSplit,
    DataImportCustomValues,
    DataImportDebitCreditMappings,
    DataImportMapping,
    DataImportRow,
    DataImportValidationError,
} from '../../../electron/common/types'

export interface ImportFileConfig {
    filePath: string;
    adapterId?: string;
    sheetName?: string;
    dataType?: string;
    mapping?: DataImportMapping;
    columnSplits?: DataImportColumnSplit[];
    debitCreditMappings?: DataImportDebitCreditMappings;
    customValues?: DataImportCustomValues;
    headers?: string[];
}

export interface ReadyImportFileConfig extends ImportFileConfig {
    dataType: string;
}

export interface ImportExecutionPayload extends Partial<ImportFileConfig> {
    caseId: number | string;
    data?: ImportFileConfig[];
}

export interface ImportFailure {
    file: string;
    error: string;
}

export interface ImportExecutionStats {
    totalImported: number;
    totalDuplicates: number;
    errors: ImportFailure[];
    skippedFiles: string[];
    skippedReasons: string[];
    /** 跨文件疑似重复等需要核对的提示（审查报告 M-1） */
    notices?: string[];
}

export interface ImportResultSummaryInput extends ImportExecutionStats {
    validationErrorCount: number;
}

export type DuplicateImportRow = DataImportRow & {
    _dataType?: string;
    _rowNumber?: unknown;
}

export interface ImportValidationFileError {
    file: string;
    sheetName?: string;
    dataType?: string;
    importedCount?: number;
    errors: DataImportValidationError[];
}

export interface DiscardErrorFilePayload {
    originalPath: string;
    sheetName?: string;
}

export interface RetryImportPayload {
    originalPath: string;
    sheetName?: string;
    dataType?: string;
    data: DataImportRow[];
}
