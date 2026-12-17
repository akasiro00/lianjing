/**
 * @file channels/profile.ts
 * @description 人物档案 IPC 通道和 API 定义
 */

import type { SecureInvoke, IpcSubscription } from '../types';

export const channels = {
    'profile.create': true,
    'profile.get': true,
    'profile.search': true,
    'profile.list': true,
    'profile.findByIdCard': true,
    'profile.extractFromBank': true,
    'profile:build': true,
    'profile:get-entities': true,
    'profile:get-graph': true,
    'profile:get-timeline': true,
    'profile:merge': true,
    'profile:unlink-attribute': true,
    'profile:find-path': true,
    'profile:progress': true,
} as const;

export function createApi(secureInvoke: SecureInvoke, ipc: IpcSubscription) {
    return {
        profile: {
            create: (caseId: any, data: any) => secureInvoke('profile.create', { caseId, data }),
            get: (caseId: any, profileId: any) => secureInvoke('profile.get', { caseId, profileId }),
            search: (caseId: any, query: any, options: any) => secureInvoke('profile.search', { caseId, query, options }),
            list: (caseId: any, page: any, pageSize: any, entityType: any, query: any) => secureInvoke('profile.list', { caseId, page, pageSize, entityType, query }),
            findByIdCard: (caseId: any, idCard: any) => secureInvoke('profile.findByIdCard', { caseId, idCard }),
            extractFromBank: (caseId: any, tableName: any) => secureInvoke('profile.extractFromBank', { caseId, tableName }),
            build: (caseId: any) => secureInvoke('profile:build', caseId),
            getEntities: (caseId: any) => secureInvoke('profile:get-entities', caseId),
            getGraph: (caseId: any) => secureInvoke('profile:get-graph', caseId),
            getTimeline: (params: any) => secureInvoke('profile:get-timeline', params),
            merge: (caseId: number, targetId: number, sourceIds: number[]) => secureInvoke('profile:merge', { caseId, targetId, sourceIds }),
            unlinkAttribute: (caseId: number, profileId: number, field: string, value: string) => secureInvoke('profile:unlink-attribute', { caseId, profileId, field, value }),
            findPath: (caseId: number, startId: number, endId: number) => secureInvoke('profile:find-path', { caseId, startId, endId }),
            onProgress: (callback: any) => {
                const subscription = (_event: any, data: any) => callback(data);
                ipc.on('profile:progress', subscription);
                return () => ipc.removeListener('profile:progress', subscription);
            }
        },
    };
}
