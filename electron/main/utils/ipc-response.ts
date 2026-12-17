/**
 * @file ipc-response.ts
 * @description IPC 统一响应格式和错误处理工具
 *
 * 使用方式：
 * ```ts
 * import { wrapHandler, IpcResponse } from '../utils/ipc-response';
 *
 * ipcMain.handle('some-channel', wrapHandler(async (event, params) => {
 *     const result = await someService.doWork(params);
 *     return result; // 自动包装为 { success: true, data: result }
 * }));
 * ```
 *
 * 前端使用：
 * ```ts
 * const response = await window.electronAPI.data.get(params);
 * if (response.success) {
 *     // 使用 response.data
 * } else {
 *     // 处理 response.error
 * }
 * ```
 */

import * as logger from './logger';

/** 统一 IPC 响应格式 */
export interface IpcResponse<T = any> {
    success: boolean;
    data?: T;
    error?: {
        code: string;
        message: string;
        details?: any;
    };
}

/** 创建成功响应 */
export function ok<T>(data: T): IpcResponse<T> {
    return { success: true, data };
}

/** 创建错误响应 */
export function fail(code: string, message: string, details?: any): IpcResponse<never> {
    return { success: false, error: { code, message, details } };
}

/**
 * IPC Handler 包装器 — 自动捕获异常并返回统一格式
 *
 * @param handler 原始业务逻辑函数
 * @param channelName 可选，用于日志标识
 */
export function wrapHandler<T>(
    handler: (...args: any[]) => Promise<T>,
    channelName?: string
): (...args: any[]) => Promise<IpcResponse<T>> {
    return async (...args: any[]): Promise<IpcResponse<T>> => {
        try {
            const data = await handler(...args);
            return ok(data);
        } catch (err: any) {
            const errorCode = err.code || 'INTERNAL_ERROR';
            const errorMessage = err.message || 'Unknown error';

            logger.error(`[IPC${channelName ? `:${channelName}` : ''}] Handler error`, {
                code: errorCode,
                message: errorMessage,
                stack: err.stack,
            });

            return fail(errorCode, errorMessage);
        }
    };
}
