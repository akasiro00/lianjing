/**
 * @file ImportTypes.ts
 * @description 定义数据导入相关的接口和类型，包括导入选项、导入结果和文件检查结果
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import type {
    DataImportPayload,
    DataImportProgressEvent,
    DataImportResult,
    DataImportValidationError,
} from '../../common/types';

export interface ImportOptions extends DataImportPayload {
    onProgress?: (progress: DataImportProgressEvent) => void;
    skippedRows?: DataImportValidationError[]; // 存储跳过行的上下文
    sensitiveFields?: string[];
}

export type ImportResult = DataImportResult;

export interface InspectResult {
    filePath: string;
    fileName: string;
    sheetName?: string;
    headers?: string[];
    signature?: string;
    rowCount?: number;
    preview?: any[];
    contextRows?: any[];
    adapterId?: string;
    adapterName?: string;
    adapterWarnings?: string[];
    recommendedTemplateId?: string;
    isFormStyle?: boolean;
    formData?: any;
    error?: string;
    errorCode?: 'PASSWORD_REQUIRED';
    triedPasswordCount?: number;
    decrypted?: boolean;
    matchedPasswordName?: string;
    fileSize?: number; // bytes
}
