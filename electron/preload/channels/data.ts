/**
 * @file channels/data.ts
 * @description 数据操作 IPC 通道和 API 定义
 */

import type {
    DataImportPayload,
    DataImportProgressEvent,
    DataImportResult,
    DataMappingPreviewRequest,
    DataMappingPreviewResult,
    IpcResponse,
} from '../../common/types';
import type { SecureInvoke, IpcSubscription } from '../types';

export const channels = {
    'import-data-to-database': true,
    'get-case-data': true,
    'delete-case-data': true,
    'clear-import-log': true,
    'clear-all-data': true,
    'clear-entire-case-data': true,
    'data:export-all': true,
    'data:export-array': true,
    'data:get-distinct-values': true,
    'data:get-bank-card-summaries': true,
    'rebuild-fts-index': true,
    'data:get-row': true,
    'data:get-import-log': true,
    'get-profile-graph': true,
    'data:preview-mapping': true,
    'data-import-progress': true,
} as const;

export function createApi(secureInvoke: SecureInvoke, ipc: IpcSubscription) {
    return {
        data: {
            import: (importData: DataImportPayload): Promise<DataImportResult> =>
                secureInvoke('import-data-to-database', importData),
            get: (params: any) => secureInvoke('get-case-data', params),
            getDistinctValues: (params: any) => secureInvoke('data:get-distinct-values', params),
            getBankCardSummaries: (params: any) => secureInvoke('data:get-bank-card-summaries', params),
            delete: (params: any) => secureInvoke('delete-case-data', params),
            clearImportLog: (params: any) => secureInvoke('clear-import-log', params),
            clear: (params: any) => secureInvoke('clear-all-data', params),
            clearAllTypes: (params: any) => secureInvoke('clear-entire-case-data', params),
            exportAll: (params: any) => secureInvoke('data:export-all', params),
            exportArray: (params: any) => secureInvoke('data:export-array', params),
            rebuildIndex: (caseId: number | string, dataType: string): Promise<IpcResponse<void>> =>
                secureInvoke('rebuild-fts-index', { caseId, dataType }),
            getRow: (table: any, id: any, caseId: any) => secureInvoke('data:get-row', { table, id, caseId }),
            getImportLog: (params: any) => secureInvoke('data:get-import-log', params),
            getProfileGraph: (params: any) => secureInvoke('get-profile-graph', params),
            previewMapping: (params: DataMappingPreviewRequest): Promise<IpcResponse<DataMappingPreviewResult>> =>
                secureInvoke('data:preview-mapping', params),
            onProgress: (callback: (data: DataImportProgressEvent) => void) => {
                const subscription = (_event: any, data: DataImportProgressEvent) => callback(data);
                ipc.on('data-import-progress', subscription);
                return () => ipc.removeListener('data-import-progress', subscription);
            }
        },
    };
}
