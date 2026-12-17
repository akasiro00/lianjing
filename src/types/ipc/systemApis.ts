import type {
    FavoriteBatchRequest,
    FavoriteBatchResult,
    FavoriteCheckRequest,
    FavoriteCheckResult,
    FavoriteListRequest,
    FavoriteListResult,
    FavoriteMapItem,
    FavoriteRemoveRequest,
    FavoriteUpdateCommentRequest,
    ImportTemplateRecord,
    ImportAdapterPackageInfo,
    ImportAdapterAiPromptRequest,
    ImportAdapterAiPromptResult,
    ImportAdapterValidationReport,
    ImportAdapterValidationRequest,
    DeriveImportAdapterRequest,
    InstallImportAdapterResult,
    SaveImportTemplateRequest,
    IpcResponse,
} from '../../../electron/common/types';
import type {
    ExportedLicenseApplication,
    LicenseApplicationInput,
} from '../../../electron/common/license';

export type ConfigPathResponse = string | IpcResponse<string>;
export type ConfigPathUpdateResponse = boolean | (IpcResponse<boolean> & { requiresRestart?: boolean });

export interface LogContentResponse {
    content: string;
    path: string;
}

export interface LicenseApi {
    getMachineId: () => Promise<string>;
    activate: (key: string) => Promise<{ valid: boolean; reason?: string }>;
    createApplication: (input: LicenseApplicationInput) => Promise<ExportedLicenseApplication>;
    activateDocument: (content: string) => Promise<{ valid: boolean; reason?: string }>;
    check: () => Promise<{ valid: boolean; reason?: string }>;
}

export interface FileApi {
    selectExportPath: () => Promise<string | null>;
    selectImportFile: (options?: any) => Promise<string[] | null>;
    selectSaveFile: (options?: any) => Promise<string | null>;
    selectDirectory: (options?: any) => Promise<string | null>;
    readText: (filePath: string) => Promise<string>;
    writeTextFile: (params: { filePath: string; content: string }) => Promise<IpcResponse<void>>;
    getPathForFile: (file: File) => string;
    parse: (filePath: string, dataType: string, options?: any) => Promise<IpcResponse<any>>;
    inspectFiles: (filePaths: string[]) => Promise<IpcResponse<any>>;
}

export interface NavigationApi {
    openWorkbench: (options: any) => void;
    goToMainPage: () => Promise<void>;
    onActivateTab: (callback: (data: any) => void) => () => void;
    removeActivateTabListener: (callback: any) => void;
}

export interface ConfigApi {
    saveProfile: (profile: any) => Promise<boolean>;
    getProfiles: () => Promise<any[]>;
    getStoragePath: () => Promise<ConfigPathResponse>;
    setStoragePath: (path: string) => Promise<ConfigPathUpdateResponse>;
    getLogPath: () => Promise<ConfigPathResponse>;
    setLogPath: (path: string) => Promise<ConfigPathUpdateResponse>;
    getMainDbPath: () => Promise<ConfigPathResponse>;
    setMainDbPath: (path: string) => Promise<ConfigPathUpdateResponse>;
    getLogContent: () => Promise<IpcResponse<LogContentResponse>>;
    getDataConfig: () => Promise<any>;
    importDataType: (sourceValue: string) => Promise<IpcResponse<any>>;
    saveDataType: (dataType: any) => Promise<boolean>;
    deleteDataType: (typeId: string) => Promise<boolean>;
    getSensitiveFields: () => Promise<string[]>;
    saveSensitiveFields: (fields: string[]) => Promise<boolean>;
    getFieldConfig: () => Promise<IpcResponse<any>>;
    saveFieldConfig: (config: any) => Promise<IpcResponse<void>>;
    resetFieldConfig: () => Promise<IpcResponse<void>>;
    exportConfigPackage: (options?: any) => Promise<IpcResponse<void>>;
    importConfigPackage: (path?: string, options?: any) => Promise<IpcResponse<{ localTemplates?: string }>>;
    selectImportPackage: () => Promise<string | null>;
    inspectPackage: (path: string) => Promise<IpcResponse<{ manifest?: any; contains?: any }>>;
    exportLogs: (targetPath: string) => Promise<boolean>;
    getImportTemplates: (dataType?: string) => Promise<IpcResponse<ImportTemplateRecord[]>>;
    saveImportTemplate: (template: SaveImportTemplateRequest) => Promise<IpcResponse<number>>;
    deleteImportTemplate: (id: number) => Promise<IpcResponse<boolean>>;
    listImportAdapters: () => Promise<IpcResponse<ImportAdapterPackageInfo[]>>;
    validateImportAdapter: (request: ImportAdapterValidationRequest) => Promise<IpcResponse<ImportAdapterValidationReport>>;
    installImportAdapter: (request: ImportAdapterValidationRequest) => Promise<IpcResponse<InstallImportAdapterResult>>;
    deriveImportAdapter: (request: DeriveImportAdapterRequest) => Promise<IpcResponse<InstallImportAdapterResult>>;
    removeImportAdapter: (adapterId: string) => Promise<IpcResponse<boolean>>;
    openImportAdapterDirectory: (kind: 'user' | 'reference') => Promise<IpcResponse<boolean>>;
    buildImportAdapterAiPrompt: (request: ImportAdapterAiPromptRequest) => Promise<IpcResponse<ImportAdapterAiPromptResult>>;
    onConfigChanged: (callback: (data: any) => void) => () => void;
}

export interface AiApi {
    saveTemplate: (data: any) => Promise<boolean>;
    getTemplate: (sceneKey: string) => Promise<string>;
    getConfig: () => Promise<any>;
    saveConfig: (config: any) => Promise<boolean>;
    chat: (
        messages: any[],
        onToken: (token: string) => void,
        onEnd: () => void,
        onError: (err: any) => void
    ) => () => void;
}

export interface SchemaApi {
    getAll: () => Promise<IpcResponse<any[]>>;
    getByName: (name: string) => Promise<IpcResponse<any>>;
    sync: () => Promise<IpcResponse<void>>;
    syncCase: (caseId: number | string, dbPath: string) => Promise<IpcResponse<void>>;
    create: (schemaDef: any) => Promise<IpcResponse<void>>;
    update: (name: string, changes: any) => Promise<IpcResponse<void>>;
    delete: (name: string, dropTable: boolean) => Promise<IpcResponse<void>>;
}

export interface SearchApi {
    global: (caseId: number | string, query: string, options?: any) => Promise<IpcResponse<{ results: any[]; total: number }>>;
}

export interface MarkApi {
    add: (params: {
        caseId: string | number;
        targetTable: string;
        targetId: string | number;
        style: string;
        comment?: string;
    }) => Promise<IpcResponse<void>>;
    remove: (params: {
        caseId: string | number;
        targetTable: string;
        targetId: string | number;
    }) => Promise<IpcResponse<void>>;
    getMap: (params: {
        caseId: string | number;
        targetTable: string;
        targetIds?: Array<string | number>;
    }) => Promise<IpcResponse<Record<string, string>>>;
}

export interface FavoriteApi {
    check: (params: FavoriteCheckRequest) => Promise<IpcResponse<FavoriteCheckResult>>;
    addBatch: (params: FavoriteBatchRequest) => Promise<IpcResponse<FavoriteBatchResult>>;
    getMap: (params: {
        caseId: string | number;
        targetTable: string;
        targetIds?: Array<string | number>;
    }) => Promise<IpcResponse<Record<string, FavoriteMapItem>>>;
    list: (params: FavoriteListRequest) => Promise<IpcResponse<FavoriteListResult>>;
    updateComment: (params: FavoriteUpdateCommentRequest) => Promise<IpcResponse<boolean>>;
    remove: (params: FavoriteRemoveRequest) => Promise<IpcResponse<number>>;
}
