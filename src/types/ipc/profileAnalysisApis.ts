import type { AnalysisResult, IpcResponse, PluginManifest, ProfileInfo } from '../../../electron/common/types';
import type {
    AnalysisPluginV1ValidationReport,
    InstallAnalysisPluginV1Result,
    InstalledAnalysisPluginV1Info,
} from '../../../electron/common/analysisPluginV1';

export interface PdfExportResult {
    success: boolean;
    path?: string;
    message?: string;
}

export interface DailyTransactionsParams {
    caseId: number | string;
    cardNumber: string | string[];
    date: string;
}

export interface ProfileApi {
    create: (caseId: number | string, data: Partial<ProfileInfo>) => Promise<IpcResponse<ProfileInfo>>;
    get: (caseId: number | string, profileId: number) => Promise<IpcResponse<ProfileInfo>>;
    search: (caseId: number | string, query: string, options?: any) => Promise<IpcResponse<ProfileInfo[]> | ProfileInfo[]>;
    list: (caseId: number | string, page: number, pageSize: number, entityType?: string, query?: string) => Promise<IpcResponse<{ rows: ProfileInfo[]; total: number }>>;
    findByIdCard: (caseId: number | string, idCard: string) => Promise<IpcResponse<ProfileInfo>>;
    extractFromBank: (caseId: number | string, tableName: string) => Promise<IpcResponse<any>>;
    build: (caseId: number | string) => Promise<IpcResponse<void>>;
    getEntities: (caseId: number | string) => Promise<IpcResponse<ProfileInfo[]>>;
    getGraph: (caseId: number | string) => Promise<IpcResponse<any>>;
    getTimeline: (params: any) => Promise<IpcResponse<any[]>>;
    merge: (caseId: number | string, targetId: number, sourceIds: number[]) => Promise<IpcResponse<void>>;
    unlinkAttribute: (caseId: number | string, profileId: number, field: string, value: string) => Promise<IpcResponse<void>>;
    findPath: (caseId: number | string, startId: number, endId: number) => Promise<IpcResponse<any>>;
    onProgress: (callback: (data: any) => void) => () => void;
}

export interface AnalysisApi {
    getOperators: () => Promise<IpcResponse<any[]>>;
    traceFunds: (params: any) => Promise<IpcResponse<any>>;
    saveReport: (caseId: number | string, subjectId: string | null, reportData: any) => Promise<IpcResponse<{ reportId?: number }>>;
    loadReport: (caseId: number | string, reportId: number | string | null, subjectId?: string | number | null) => Promise<IpcResponse<any>>;
    getReportList: (caseId: number | string, algorithmId?: string, subjectId?: string | number | null) => Promise<IpcResponse<any[]>>;
    getPagedResults: (
        caseId: number | string,
        reportId: number,
        page: number,
        pageSize: number,
        orderBy?: string,
        orderDir?: 'asc' | 'desc',
        searchQuery?: string
    ) => Promise<IpcResponse<any[]>>;
    deleteReport: (caseId: number | string, reportId: number) => Promise<IpcResponse<void>>;
    exportPdf: (htmlContent: string, defaultFilename: string) => Promise<PdfExportResult>;
    listPlugins: () => Promise<IpcResponse<PluginManifest[]>>;
    runV1Plugin: (pluginId: string, caseId: number | string, bankCards: string[], params?: any, selection?: any) => Promise<IpcResponse<any>>;
    validateV1Package: (sourcePath: string) => Promise<IpcResponse<AnalysisPluginV1ValidationReport>>;
    installV1Package: (sourcePath: string, expectedPackageHash: string) => Promise<IpcResponse<InstallAnalysisPluginV1Result>>;
    listV1Packages: () => Promise<IpcResponse<InstalledAnalysisPluginV1Info[]>>;
    removeV1Package: (pluginId: string) => Promise<IpcResponse<{ removed: boolean }>>;
    getV1DatasetPage: (executionId: string, datasetId: string, cursor: string | null, limit: number) => Promise<IpcResponse<any>>;
    exportV1Dataset: (executionId: string, datasetId: string, fileName?: string) => Promise<IpcResponse<{ canceled: boolean; path?: string; rowCount?: number }>>;
    cancelV1: (executionId: string) => Promise<IpcResponse<{ success: boolean }>>;
    cancelActiveV1: () => Promise<IpcResponse<{ success: boolean }>>;
    cleanupV1: (executionId: string) => Promise<IpcResponse<{ success: boolean }>>;
    exportPlugin: (pluginId: string) => Promise<IpcResponse<void>>;
    deletePlugin: (pluginId: string) => Promise<IpcResponse<void>>;
    onProgress: (callback: (data: any) => void) => () => void;
    traceSource: (caseId: number | string, transaction: any, options?: any) => Promise<IpcResponse<any[]>>;
    traceTarget: (caseId: number | string, transaction: any, options?: any) => Promise<IpcResponse<any[]>>;
    getTransactionsWithContext: (caseId: number | string, transaction: any, options?: any) => Promise<IpcResponse<any[]>>;
    getPivotFilterValues: (caseId: number | string, dataType: string, field: string) => Promise<IpcResponse<any[]>>;
    getDailyTransactions: (params: DailyTransactionsParams) => Promise<IpcResponse<any[]>>;
    getNodeTimeline: (caseId: number | string, account: string) => Promise<IpcResponse<any[]>>;
    runIntelligence: (params: any) => Promise<IpcResponse<any[]>>;
    generateInvestigativeReport: (params: any) => Promise<IpcResponse<string>>;
}

export interface MoneyApi {
    analyzeFlow: (params: any) => Promise<IpcResponse<any>>;
    detectCycles: (params: any) => Promise<IpcResponse<any[][]>>;
    getFlowDetails: (params: any) => Promise<IpcResponse<any[]>>;
    analyzeInterestChain: (params: any) => Promise<IpcResponse<any>>;
    getNodeTimeline: (caseId: number, account: string) => Promise<IpcResponse<any[]>>;
}
