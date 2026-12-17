/**
 * @file GlobalErrorHandler.ts
 * @description 全局错误处理类，统一处理 Vue 组件错误、Window 全局错误和未处理的 Promise 拒绝
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { App } from 'vue';
import { logger } from './logger';
import { AppError } from '../../electron/common/AppError';

export class GlobalErrorHandler {
    static setup(app: App) {
        // 1. Vue 组件错误
        app.config.errorHandler = (err, instance, info) => {
            const appError = AppError.from(err);
            logger.error(`[Vue Error] ${appError.message}`, {
                info,
                code: appError.code,
                stack: appError.stack
            });
        };

        // 2. 全局 Window 错误
        window.onerror = (message, source, lineno, colno, error) => {
            const appError = AppError.from(error || message);
            logger.error(`[Window Error] ${appError.message}`, {
                source,
                lineno,
                colno,
                stack: appError.stack
            });
            return true; // 阻止默认的浏览器错误处理
        };

        // 3. 未处理的 Promise 拒绝
        window.onunhandledrejection = (event) => {
            const appError = AppError.from(event.reason);
            logger.error(`[Unhandled Rejection] ${appError.message}`, {
                stack: appError.stack
            });
        };

        logger.info('[GlobalErrorHandler] Setup complete');
    }
}
