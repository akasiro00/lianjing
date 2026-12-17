/**
 * @file channels/case.ts
 * @description 案件管理 IPC 通道和 API 定义
 */

import type { SecureInvoke } from '../types';

export const channels = {
    'get-cases': true,
    'get-case-by-id': true,
    'create-case': true,
    'update-case': true,
    'delete-case': true,
    'export-case': true,
    'import-case': true,
    'clear-all-data': true,
    'clear-entire-case-data': true,
} as const;

export function createApi(secureInvoke: SecureInvoke) {
    return {
        case: {
            getAll: (filter: any) => secureInvoke('get-cases', filter),
            getById: (id: any) => secureInvoke('get-case-by-id', id),
            create: (caseData: any) => secureInvoke('create-case', caseData),
            update: (caseData: any) => secureInvoke('update-case', caseData),
            delete: (id: any) => secureInvoke('delete-case', id),
            export: (caseId: any, options: any) => secureInvoke('export-case', caseId, options),
            import: (filePath: any, options: any) => secureInvoke('import-case', filePath, options),
            importCase: (filePath: any, options: any) => secureInvoke('import-case', filePath, options),
        },
        clear: (params: any) => secureInvoke('clear-all-data', params),
        clearAllTypes: (params: any) => secureInvoke('clear-entire-case-data', params),
    };
}
