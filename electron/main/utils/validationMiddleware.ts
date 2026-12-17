/**
 * @file validationMiddleware.ts
 * @description IPC 验证中间件，使用 Zod 模式验证 IPC 参数
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { z } from 'zod';
import { IpcMainInvokeEvent } from 'electron';
import * as logger from '../utils/logger';

/**
 * 高阶函数：使用 Zod 模式验证 IPC 参数。
 * 
 * @param schema 用于验证参数的 Zod 模式
 * @param handler 原始 IPC 处理函数
 * @returns 一个在执行前验证参数的包装处理程序
 */
export const validateIpc = <T extends z.ZodType>(
    schema: T,
    handler: (event: IpcMainInvokeEvent, args: z.infer<T>) => Promise<any>
) => {
    return async (event: IpcMainInvokeEvent, args: any) => {
        const result = schema.safeParse(args);

        if (!result.success) {
            const errorMsg = result.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ');
            logger.error(`[IPC Validation] 处理程序参数验证失败: ${errorMsg}`, { args });

            // 如果可能，返回标准错误格式，或抛出异常
            // 假设客户端期望某些调用返回 { success: false, message: ... }，
            // 但标准 invoke 会抛出错误，该错误会被客户端包装器捕获。
            // 让我们抛出一个 Error，Electron 会将其传递回渲染进程（被包装）。
            throw new Error(`无效参数: ${errorMsg}`);
        }

        // 将经过验证（且可能已转换）的数据传递给处理程序
        return handler(event, result.data);
    };
};
