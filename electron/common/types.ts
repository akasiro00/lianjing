/**
 * @file types.ts
 * @description 全局共享的核心业务类型定义，用于跨主进程和渲染进程共享，减少 any 泛滥。
 */

import type { DataImportColumnSplit } from './importColumnSplit';
export type { DataImportColumnSplit, DataImportColumnSplitMode } from './importColumnSplit';
import type { DataImportDebitCreditMappings } from './importDebitCreditMapping';
export type {
    DataImportDebitCreditDirection,
    DataImportDebitCreditMappingEntry,
    DataImportDebitCreditMappingValue,
    DataImportDebitCreditMappings,
} from './importDebitCreditMapping';

// --- 基础通信类型 ---
export interface IpcResponse<T = any> {
    success: boolean;
    data?: T;
    message?: string;
    total?: number;
    rows?: any[];
    [key: string]: any;
}

// --- Import templates ---
export type ImportTemplateMappings = Record<string, string | string[]>;

export interface SaveImportTemplateRequest {
    id?: number;
    name: string;
    dataType: string;
    mappings: ImportTemplateMappings | string;
    defaults?: DataImportCustomValues | string;
    columnSplits?: DataImportColumnSplit[] | string;
    debitCreditMappings?: DataImportDebitCreditMappings | string;
    adapterId?: string;
    adapterVersion?: string;
    templateKey?: string;
    source?: ImportAdapterSource;
    overwrite?: boolean;
}

export interface ImportTemplateRecord {
    id: number;
    name: string;
    data_type: string;
    mappings: ImportTemplateMappings;
    defaults?: DataImportCustomValues;
    column_splits?: DataImportColumnSplit[];
    debit_credit_mappings?: DataImportDebitCreditMappings;
    adapter_id?: string;
    adapter_version?: string;
    template_key?: string;
    source?: ImportAdapterSource;
    is_system?: boolean | number;
    created_at?: string;
    updated_at?: string;
}

export interface ImportTemplateStorageRow extends Omit<ImportTemplateRecord, 'mappings' | 'defaults' | 'column_splits' | 'debit_credit_mappings'> {
    mappings: ImportTemplateMappings | string;
    defaults?: DataImportCustomValues | string;
    column_splits?: DataImportColumnSplit[] | string;
    debit_credit_mappings?: DataImportDebitCreditMappings | string;
}

// --- Import adapter packages ---
export type ImportAdapterSource = 'system' | 'user';

export interface ImportAdapterPackageInfo {
    id: string;
    name: string;
    packageVersion?: string;
    schemaVersion?: string;
    dataType: 'bank';
    source: ImportAdapterSource;
    fileTypes: string[];
    recommendedTemplateId?: string;
    templateKey?: string;
    templateName?: string;
    derivedFrom?: {
        adapterId: string;
        packageVersion?: string;
    };
    installedAt?: string;
}

export interface ImportAdapterValidationRequest {
    packagePath: string;
    sampleFilePath: string;
    caseId: number | string;
}

export interface DeriveImportAdapterRequest {
    name: string;
    sampleFilePath: string;
    sheetName?: string;
    caseId: number | string;
    headers: string[];
    mapping: DataImportMapping;
    columnSplits?: DataImportColumnSplit[];
    debitCreditMappings?: DataImportDebitCreditMappings;
    customValues?: DataImportCustomValues;
    defaults?: DataImportCustomValues;
    baseAdapterId?: string;
}

export interface ImportAdapterValidationReport {
    valid: boolean;
    errors: string[];
    warnings: string[];
    packageInfo?: ImportAdapterPackageInfo;
    sampleFileName?: string;
    sheetName?: string;
    confidence?: number;
    matchReason?: string;
    headers: string[];
    contextRows: DataImportRow[];
    previewRows: DataImportRow[];
    rowCount: number;
    mappedFields: string[];
    importedCount: number;
    duplicateCount: number;
    skippedCount: number;
    validationErrors: DataImportValidationError[];
    datasetSummaries?: Array<{
        id: string;
        role: 'transaction' | 'lookup';
        sheetNames: string[];
        rowCount: number;
    }>;
    resolutionEvidence?: Array<{
        transactionRowNumber: number;
        targetField: string;
        sourceDataset: string;
        sourceField: string;
        sourceSheetName?: string;
        sourceRowNumber: number;
        relationIds: string[];
    }>;
    rolledBack: true;
}

export interface InstallImportAdapterResult {
    adapter: ImportAdapterPackageInfo;
    validation: ImportAdapterValidationReport;
}

export interface ImportAdapterAiPromptRequest {
    sampleFilePath: string;
}

export interface ImportAdapterSanitizedSheet {
    sheetName: string;
    sampleMatrix: string[][];
}

export interface ImportAdapterAiPromptResult {
    summary: {
        fileType: string;
        sheetCount: number;
        sheets: ImportAdapterSanitizedSheet[];
    };
    prompt: string;
}

// --- Data import execution ---
export type DataImportRow = Record<string, unknown>;
export type DataImportMapping = Record<string, string | string[]>;
export type DataImportCustomValues = Record<string, unknown>;

export interface DataImportProgressEvent {
    phase?: string;
    message?: string;
    processed?: number;
    total?: number;
    imported?: number;
    duplicates?: number;
}

export interface DataImportValidationError {
    row: DataImportRow;
    reason: string;
    errorFields?: string[];
    errorKeys?: string[];
}

export interface DataImportPayload {
    caseId: number | string;
    dataType: string;
    adapterId?: string;
    sourceFile?: string;
    data?: DataImportRow[] | null;
    mapping?: DataImportMapping;
    columnSplits?: DataImportColumnSplit[];
    debitCreditMappings?: DataImportDebitCreditMappings;
    customValues?: DataImportCustomValues;
    skipFileCheck?: boolean;
    forceImport?: boolean;
    forceRowImport?: boolean;
    sheetName?: string;
    overwrite?: boolean;
}

export interface DataImportResult {
    success: boolean;
    message?: string;
    importedCount?: number;
    duplicateCount?: number;
    totalCount?: number;
    needConfirm?: boolean;
    fileHash?: string;
    skippedCount?: number;
    skippedReasons?: string[];
    validationErrors?: DataImportValidationError[];
    duplicateDetails?: DataImportRow[];
    row?: DataImportRow;
    reason?: string;
    logFile?: string;
    /** 需要用户留意但不算错误的提示，如跨文件疑似重复（审查报告 M-1） */
    notices?: string[];
    /** 疑似与已导入文件重复的流水 id（双方都列出），供核对 */
    suspectedOverlapRowIds?: Array<number | string>;
}

export interface DataMappingPreviewRequest {
    dataType: string;
    mapping?: DataImportMapping;
    columnSplits?: DataImportColumnSplit[];
    debitCreditMappings?: DataImportDebitCreditMappings;
    customValues?: DataImportCustomValues;
    rows: DataImportRow[];
}

export type DataMappingPreviewResult = Array<DataImportRow | null>;

// --- Data favorites ---
export type FavoriteDuplicateMode = 'overwrite' | 'merge' | 'skip' | 'cancel';

export interface FavoriteBatchRequest {
    caseId: number | string;
    targetTable: string;
    dataType?: string;
    rows?: DataImportRow[];
    targetIds?: Array<number | string>;
    filters?: Record<string, string | string[]>;
    globalSearch?: string;
    orderBy?: string;
    orderDir?: 'asc' | 'desc';
    comment?: string;
    duplicateMode?: FavoriteDuplicateMode;
}

export interface FavoriteCheckRequest extends Omit<FavoriteBatchRequest, 'comment' | 'duplicateMode'> {}

export interface FavoriteCheckResult {
    total: number;
    duplicateCount: number;
    duplicateIds: string[];
}

export interface FavoriteBatchResult extends FavoriteCheckResult {
    inserted: number;
    updated: number;
    skipped: number;
    needConfirm?: boolean;
}

export interface FavoriteMapItem {
    id: number;
    target_id: string;
    comment: string;
    updated_at?: string;
}

export interface FavoriteListRequest {
    caseId: number | string;
    targetTable?: string;
    page?: number;
    pageSize?: number;
    search?: string;
    orderBy?: string;
    orderDir?: 'asc' | 'desc';
}

export interface FavoriteListRow extends DataImportRow {
    id: number | string;
    favorite_id: number;
    favorite_comment: string;
    favorite_created_at?: string;
    favorite_updated_at?: string;
    target_table: string;
    target_id: string;
}

export interface FavoriteListResult {
    data: FavoriteListRow[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
}

export interface FavoriteUpdateCommentRequest {
    caseId: number | string;
    targetTable: string;
    targetId: number | string;
    comment?: string;
}

export interface FavoriteRemoveRequest {
    caseId: number | string;
    targetTable: string;
    targetIds: Array<number | string>;
}

// --- 核心业务实体 ---
export interface CaseInfo {
    id: number | string;
    case_name: string;
    case_number?: string;
    case_status?: string;
    description?: string;
    password?: string;
    case_start_time?: string;
    created_time?: string;
    updated_time?: string;
    closed_status?: number;
}

export interface ProfileInfo {
    id?: number | string;
    case_id: number | string;
    entity_type: 'person' | 'company' | 'other';
    name?: string;
    id_card?: string;
    credit_code?: string;
    phones?: string | string[];
    accounts?: string | string[];
    addresses?: string | string[];
    extra_data?: any;
    created_time?: string;
    updated_time?: string;
}

// --- 插件系统 ---
export interface PluginManifest {
    id: string;
    name: string;
    version: string;
    description: string;
    entry: string;
    category?: string;
    params?: PluginParamDef[];
}

export interface PluginParamDef {
    key: string;
    label: string;
    type: 'string' | 'number' | 'boolean' | 'select' | 'date';
    default?: any;
    required?: boolean;
    options?: { label: string; value: any }[];
    description?: string;
}

export interface AnalysisResult {
    type: string;
    title: string;
    count: number;
    data: any[];
    summary: string;
    level: 'info' | 'warning' | 'danger';
    timestamp: string;
}
