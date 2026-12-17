import type {
    CaseInfo,
    DataImportPayload,
    DataImportProgressEvent,
    DataImportResult,
    DataMappingPreviewRequest,
    DataMappingPreviewResult,
    IpcResponse
} from '../../../electron/common/types';

export interface CaseApi {
    getAll: (filter?: any) => Promise<IpcResponse<CaseInfo[]>>;
    getById: (id: number | string) => Promise<IpcResponse<CaseInfo>>;
    create: (caseData: Partial<CaseInfo>) => Promise<IpcResponse<{ id: number }>>;
    update: (updateData: Partial<CaseInfo>) => Promise<IpcResponse<void>>;
    delete: (caseId: number | string) => Promise<IpcResponse<void>>;
    export: (caseId: number | string, formData: any) => Promise<IpcResponse<void>>;
    import: (filePath: string, formData: any) => Promise<IpcResponse<void>>;
    importCase: (filePath: string, formData: any) => Promise<IpcResponse<void>>;
}

export interface DataApi {
    import: (importData: DataImportPayload) => Promise<DataImportResult>;
    get: (params: any) => Promise<IpcResponse<any[]> & { total?: number; page?: number; pageSize?: number; totalPages?: number }>;
    getDistinctValues: (params: { caseId: number | string, dataType: string, field: string }) => Promise<IpcResponse<string[]>>;
    getBankCardSummaries: (params: any) => Promise<IpcResponse<any[]> & { total?: number; totalTransactions?: number; page?: number; pageSize?: number; totalPages?: number }>;
    getRow: (table: string, id: number, caseId: number | string) => Promise<IpcResponse<any>>;
    getImportLog: (params: { caseId: number | string, id: string | number }) => Promise<IpcResponse<any>>;
    getProfileGraph: (params: { caseId: number | string, profileId: number }) => Promise<IpcResponse<any>>;
    export: (options: any) => Promise<IpcResponse<void>>;
    exportAll: (options: any) => Promise<IpcResponse<void>>;
    exportArray: (options: any) => Promise<IpcResponse<void>>;
    delete: (options: any) => Promise<IpcResponse<{ deletedCount?: number }>>;
    clear: (params: any) => Promise<IpcResponse<void>>;
    clearAllTypes: (params: any) => Promise<IpcResponse<void>>;
    clearImportLog: (params: any) => Promise<IpcResponse<void>>;
    rebuildIndex: (caseId: number | string, dataType: string) => Promise<IpcResponse<void>>;
    previewMapping: (params: DataMappingPreviewRequest) => Promise<IpcResponse<DataMappingPreviewResult>>;
    onProgress: (callback: (data: DataImportProgressEvent) => void) => () => void;
}
