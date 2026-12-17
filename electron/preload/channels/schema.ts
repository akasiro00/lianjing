/**
 * @file channels/schema.ts
 * @description Schema 管理 IPC 通道和 API 定义
 */

import type { SecureInvoke } from '../types';

export const channels = {
    'schema:get-all': true,
    'schema:get-by-name': true,
    'schema:sync': true,
    'schema:sync-case': true,
    'schema:create': true,
    'schema:update': true,
    'schema:delete': true,
} as const;

export function createApi(secureInvoke: SecureInvoke) {
    return {
        schema: {
            getAll: () => secureInvoke('schema:get-all'),
            getByName: (name: any) => secureInvoke('schema:get-by-name', name),
            sync: () => secureInvoke('schema:sync'),
            syncCase: (caseId: any, dbPath: any) => secureInvoke('schema:sync-case', caseId, dbPath),
            create: (schemaDef: any) => secureInvoke('schema:create', schemaDef),
            update: (name: any, changes: any) => secureInvoke('schema:update', name, changes),
            delete: (name: any, dropTable: any) => secureInvoke('schema:delete', name, dropTable),
        },
    };
}
