/**
 * @file channels/misc.ts
 * @description 搜索、资金分析、数据标记、License 等小型 IPC 通道和 API 定义
 */

import type { SecureInvoke } from '../types';

export const channels = {
    // Search
    'search:global': true,
    'search:rebuild': true,
    // Money Analysis
    'money:analyze': true,
    'money:cycles': true,
    'money:flow-details': true,
    'money:analyze-interest-chain': true,
    // Data Marking
    'mark:add': true,
    'mark:remove': true,
    'mark:get-map': true,
    // Data Favorites
    'favorite:check': true,
    'favorite:add-batch': true,
    'favorite:get-map': true,
    'favorite:list': true,
    'favorite:update-comment': true,
    'favorite:remove': true,
    // License
    'license:get-machine-id': true,
    'license:activate': true,
    'license:create-application': true,
    'license:activate-document': true,
    'license:check': true,
} as const;

export function createApi(secureInvoke: SecureInvoke) {
    return {
        search: {
            global: (caseId: any, query: any, options: any) => secureInvoke('search:global', { caseId, query, options }),
            rebuildIndex: (caseId: any) => secureInvoke('search:rebuild', caseId)
        },
        money: {
            analyzeFlow: (params: any) => secureInvoke('money:analyze', params),
            detectCycles: (params: any) => secureInvoke('money:cycles', params),
            getFlowDetails: (params: any) => secureInvoke('money:flow-details', params),
            analyzeInterestChain: (params: any) => secureInvoke('money:analyze-interest-chain', params),
        },
        mark: {
            add: (params: any) => secureInvoke('mark:add', params),
            remove: (params: any) => secureInvoke('mark:remove', params),
            getMap: (params: any) => secureInvoke('mark:get-map', params)
        },
        favorite: {
            check: (params: any) => secureInvoke('favorite:check', params),
            addBatch: (params: any) => secureInvoke('favorite:add-batch', params),
            getMap: (params: any) => secureInvoke('favorite:get-map', params),
            list: (params: any) => secureInvoke('favorite:list', params),
            updateComment: (params: any) => secureInvoke('favorite:update-comment', params),
            remove: (params: any) => secureInvoke('favorite:remove', params),
        },
        license: {
            getMachineId: () => secureInvoke('license:get-machine-id'),
            activate: (key: string) => secureInvoke('license:activate', key),
            createApplication: (input: any) => secureInvoke('license:create-application', input),
            activateDocument: (content: string) => secureInvoke('license:activate-document', content),
            check: () => secureInvoke('license:check')
        },
    };
}
