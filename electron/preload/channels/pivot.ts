/**
 * @file channels/pivot.ts
 * @description 数据透视表 IPC 通道和 API 定义
 * @author xq
 * @date 2026-03-31
 */

import type { SecureInvoke, IpcSubscription } from '../types'

export const channels = {
    'pivot:getFields': true,
    'pivot:generate': true,
    'pivot:generate-async': true,
    'pivot:task-status': true,
    'pivot:cancel-task': true,
    'pivot:register-progress': true,
    'pivot:progress-update': true,  // 事件监听通道
    'pivot:drilldown': true,
    'pivot:bank-summary': true,
    'pivot:bank-drilldown': true,
    'pivot:saveConfig': true,
    'pivot:getConfigs': true,
    'pivot:loadConfig': true,
    'pivot:deleteConfig': true,
    'pivot:export': true
} as const

export function createApi(secureInvoke: SecureInvoke, ipc: IpcSubscription) {
    return {
        pivot: {
            getFields: (params: { caseId: string; dataType: string }) =>
                secureInvoke('pivot:getFields', params),
            generate: (config: any) =>
                secureInvoke('pivot:generate', config),
            generateAsync: (config: any & { taskId: string }) =>
                secureInvoke('pivot:generate-async', config),
            taskStatus: (taskId: string) =>
                secureInvoke('pivot:task-status', taskId),
            cancelTask: (taskId: string) =>
                secureInvoke('pivot:cancel-task', taskId),
            registerProgress: (taskId: string) =>
                secureInvoke('pivot:register-progress', taskId),
            onProgressUpdate: (callback: (data: { taskId: string; progress: number; message: string }) => void) => {
                const subscription = (_event: any, data: { taskId: string; progress: number; message: string }) => callback(data)
                ipc.on('pivot:progress-update', subscription)
                return () => ipc.removeListener('pivot:progress-update', subscription)
            },
            drilldown: (params: {
                caseId: string
                dataType: string
                rowFilters: Record<string, any>
                colFilters: Record<string, any>
                filterFields?: any[]
                globalSearch?: string
                limit?: number
            }) =>
                secureInvoke('pivot:drilldown', params),
            bankSummary: (params: any) =>
                secureInvoke('pivot:bank-summary', params),
            bankDrilldown: (params: any) =>
                secureInvoke('pivot:bank-drilldown', params),
            saveConfig: (request: {
                caseId: string
                name: string
                config: any
            }) =>
                secureInvoke('pivot:saveConfig', request),
            getConfigs: (caseId: string) =>
                secureInvoke('pivot:getConfigs', caseId),
            loadConfig: (params: { caseId: string; configId: number | string }) =>
                secureInvoke('pivot:loadConfig', params),
            deleteConfig: (params: { caseId: string; configId: number | string }) =>
                secureInvoke('pivot:deleteConfig', params),
            export: (params: { filePath: string; taskId?: string; result?: any }) =>
                secureInvoke('pivot:export', params)
        }
    }
}
