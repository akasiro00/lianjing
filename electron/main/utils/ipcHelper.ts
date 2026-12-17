import { IpcMainInvokeEvent } from 'electron';
import * as logger from './logger';

export interface IpcResponse<T = any> {
    success: boolean;
    data?: T;
    message?: string;
    error?: any;
}

/**
 * 包装 IPC handler以提供统一的错误处理和日志记录
 * @param handler 业务逻辑函数
 * @returns 统一格式的 IPC 响应
 */
/**
 * 将内部技术性错误信息翻译为可展示给用户的中文提示。
 * 预算标记（[BUDGET_*]）与取消类错误是分析引擎的正常受控路径，原文直接弹给用户会造成困惑。
 * 未识别的错误保留原文（比误译更利于排障），完整信息始终已写入日志。
 */
export function toUserFacingMessage(rawMessage: string): string {
    const message = String(rawMessage || '').trim();
    if (!message) return '未知错误';
    if (message.includes('[BUDGET_RESULT_ROWS]')) return '分析结果行数超过预算上限，请缩小分析范围（如减少对象、缩短时间区间）';
    if (message.includes('[BUDGET_ROWS_READ]')) return '分析扫描的数据量超过预算上限，请缩小分析范围';
    if (message.includes('[BUDGET_QUERIES]')) return '分析查询次数超过预算上限，请缩小分析范围';
    if (message.includes('[BUDGET_MEMORY]')) return '分析内存占用超过沙箱上限，请缩小分析范围或联系开发者提供原生实现';
    if (message.includes('[BUDGET_TEMP_STORAGE]')) return '分析临时存储超过预算上限，请缩小分析范围';
    if (message.includes('[BUDGET_DEADLINE]') || /deadline exceeded/i.test(message)) return '分析执行超时，请缩小分析范围后重试';
    if (/execution cancelled|cancelled/i.test(message)) return '分析已取消';
    if (/Only one analysis algorithm can run at a time/i.test(message)) return '已有分析正在运行，请等待完成或取消后再试';
    if (/Analysis execution not found/i.test(message)) return '分析结果已过期或被清理，请重新执行分析';
    return message;
}

/**
 * knex 的报错信息形如 "insert into `t` (...) values ('张三', '1101...') - SQLITE_ERROR: ..."，
 * 前半段带着绑定值（姓名、证件号）。写日志和回传界面前只保留 " - " 之后的数据库错误。
 */
export function stripSqlFromErrorMessage(rawMessage: string): string {
    const message = String(rawMessage ?? '');
    const match = /^\s*(select|insert|update|delete|with|replace|create|alter|drop|pragma)\b[\s\S]*? - ((?:SQLITE_|ER_|[A-Z_]+:)[\s\S]*)$/i.exec(message);
    return match ? match[2] : message;
}

export const handleIpc = <T>(
    handler: (event: IpcMainInvokeEvent, ...args: any[]) => Promise<T>
) => {
    return async (event: IpcMainInvokeEvent, ...args: any[]): Promise<IpcResponse<T>> => {
        try {
            const data = await handler(event, ...args);
            // 如果返回的数据已经符合 IpcResponse 结构，直接返回
            if (data && typeof data === 'object' && 'success' in data) {
                return data as unknown as IpcResponse<T>;
            }
            return { success: true, data };
        } catch (error: any) {
            const safeMessage = stripSqlFromErrorMessage(error?.message);
            const safeStack = String(error?.stack || '').split(String(error?.message || '\u0000')).join(safeMessage);
            logger.error('[IPC Error]', { message: safeMessage, stack: safeStack });
            return {
                success: false,
                message: toUserFacingMessage(safeMessage),
                error: process.env.NODE_ENV === 'development'
                    ? { name: String(error?.name || 'Error'), message: String(error?.message || error), stack: String(error?.stack || '') }
                    : undefined
            };
        }
    };
};
