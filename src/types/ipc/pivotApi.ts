import type { IpcResponse } from '../../../electron/common/types';
// 仅类型导入（构建期擦除，无运行时耦合）：直接复用主进程的契约定义，
// 后端改字段名时前端在编译期即可发现，而不是运行时拿到 undefined
import type {
    BankPivotDrilldownParams,
    BankPivotDrilldownResult,
    BankPivotSummaryParams,
    BankPivotSummaryResult,
    DrilldownParams,
    FieldInfo,
    PivotConfig,
    PivotConfigList,
    PivotResult,
} from '../../../electron/main/types/pivot';

export interface PivotApi {
    getFields: (params: { caseId: string; dataType: string }) => Promise<IpcResponse<FieldInfo[]>>;
    generate: (config: PivotConfig) => Promise<IpcResponse<PivotResult>>;
    generateAsync: (config: PivotConfig & { taskId: string }) => Promise<IpcResponse<{ taskId: string }>>;
    taskStatus: (taskId: string) => Promise<IpcResponse<{ status: string; progress: number; result?: PivotResult; error?: string }>>;
    cancelTask: (taskId: string) => Promise<IpcResponse<void>>;
    registerProgress: (taskId: string) => Promise<IpcResponse<void>>;
    onProgressUpdate: (callback: (data: { taskId: string; progress: number; message: string }) => void) => () => void;
    drilldown: (params: DrilldownParams) => Promise<IpcResponse<Record<string, unknown>[]>>;
    bankSummary: (params: Omit<BankPivotSummaryParams, 'caseId'> & { caseId: string | number }) => Promise<IpcResponse<BankPivotSummaryResult>>;
    bankDrilldown: (params: Omit<BankPivotDrilldownParams, 'caseId'> & { caseId: string | number }) => Promise<IpcResponse<BankPivotDrilldownResult>>;
    saveConfig: (request: {
        caseId: string
        name: string
        config: PivotConfig
    }) => Promise<IpcResponse<void>>;
    getConfigs: (caseId: string) => Promise<IpcResponse<PivotConfigList[]>>;
    loadConfig: (params: { caseId: string; configId: number | string }) => Promise<IpcResponse<PivotConfig | null>>;
    deleteConfig: (params: { caseId: string; configId: number | string }) => Promise<IpcResponse<void>>;
    export: (params: { filePath: string; taskId?: string; result?: PivotResult }) => Promise<IpcResponse<void>>;
}
