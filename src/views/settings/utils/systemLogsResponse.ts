import type { IpcResponse } from '../../../../electron/common/types'

export interface SystemLogContent {
  content: string;
  path: string;
}

export type SystemLogContentResponse = IpcResponse<SystemLogContent> | SystemLogContent

function isIpcResponse(response: SystemLogContentResponse): response is IpcResponse<SystemLogContent> {
  return Boolean(response && typeof response === 'object' && 'success' in response)
}

function normalizeLogContent(value: unknown): SystemLogContent {
  if (!value || typeof value !== 'object') {
    throw new Error('日志响应格式异常')
  }

  const record = value as Partial<SystemLogContent>
  return {
    content: typeof record.content === 'string' ? record.content : '',
    path: typeof record.path === 'string' ? record.path : '',
  }
}

export function resolveSystemLogContent(response: SystemLogContentResponse): SystemLogContent {
  if (isIpcResponse(response)) {
    if (!response.success) {
      throw new Error(response.message || '日志加载失败')
    }
    return normalizeLogContent(response.data)
  }

  return normalizeLogContent(response)
}
