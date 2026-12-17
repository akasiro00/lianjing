/**
 * @file GlobalErrorHandler.ts
 * @description 全局错误处理类，用于捕获未捕获的异常和未处理的 Promise 拒绝
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { app, dialog } from 'electron';
import * as logger from './logger';
import { AppError } from '../../common/AppError';

export class GlobalErrorHandler {
    private static isSetup = false;

    static setup() {
        if (this.isSetup) return;

        // 1. 未捕获的异常
        process.on('uncaughtException', (error: any) => {
            this.handleError('Uncaught Exception', error);
        });

        // 2. 未处理的 Promise 拒绝
        process.on('unhandledRejection', (reason: any) => {
            this.handleError('Unhandled Rejection', reason);
        });

        this.isSetup = true;
        logger.info('[GlobalErrorHandler] 设置完成');
    }

    private static handleError(type: string, error: any) {
        const appError = AppError.from(error);

        logger.error(`[${type}] ${appError.message}`, {
            code: appError.code,
            stack: appError.stack,
            context: appError.context
        });

        // 可选：针对致命错误或特定类型显示对话框
        // if (appError.level === 'fatal') {
        //     dialog.showErrorBox('Critical Error', appError.message);
        //     app.quit();
        // }
    }
}
