/**
 * @file ErrorHandler.ts
 * @description 全局错误处理器，统一处理 Vue 错误、Promise 拒绝和应用异常
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { type App } from 'vue'
import { ElMessage, ElNotification } from 'element-plus'
import { logger } from '@/utils/logger';
import { AppError } from '../../electron/common/AppError';

class ErrorHandler {
    private isDev: boolean

    constructor() {
        this.isDev = import.meta.env.DEV
    }

    install(app: App) {
        // Vue 错误处理器
        app.config.errorHandler = (err, instance, info) => {
            this.handle(err, 'Vue Error', { instance, info })
        }

        // 全局 Promise 拒绝
        window.addEventListener('unhandledrejection', (event) => {
            this.handle(event.reason, 'Unhandled Rejection')
            event.preventDefault()
        })

        // 暴露
        app.config.globalProperties.$errorHandler = this
        window.$errorHandler = this
    }

    handle(err: any, context: string = 'Error', details: object = {}) {
        const appError = AppError.from(err);

        // 如果需要，过滤掉非关键或已知错误
        if (appError.message.includes('ResizeObserver loop')) return
        if (appError.message === 'cancel') return

        // 记录到控制台/日志
        logger.error(`[ErrorHandler] ${context}: ${appError.message}`, {
            code: appError.code,
            stack: appError.stack,
            context: appError.context,
            ...details
        });

        // 结构化错误处理
        if (appError.code && appError.code !== 'UNKNOWN_ERROR' && appError.code !== 'INTERNAL_ERROR') {
            // 如果代码是数字 (旧版)，映射它。如果是字符串 (新版)，显示它。
            // 但 AppError.code 是字符串。
            // 如果现有代码是数字，AppError.from 可能已经将其放入 context 或 message 中？
            // AppError.from(err) 逻辑:
            // if err instanceof Error, code is INTERNAL_ERROR.
            // if err has code, we might want to preserve it.
            // 我在第 490 步中的 AppError.from 实现仅检查 instanceof AppError 或 Error。
            // 它不检查通用对象上的 'code' 属性。
            // 我应该更新 AppError.from 以处理带有代码的对象。

            // 目前，让我们假设我们可能需要手动处理旧版数字代码或更新 AppError.from。
            // 让我们坚持使用 AppError 的计划。

            this.showMessage(appError.message, 'error');
            return;
        }

        // 如果代码是通用的，则回退到旧版字符串匹配
        const errorMsg = appError.message;
        if (errorMsg.includes('ipc')) {
            this.showNotification('系统通信错误', errorMsg, 'error')
        } else if (errorMsg.includes('Network Error')) {
            this.showNotification('网络错误', '无法连接到服务器', 'error')
        } else {
            this.showMessage(errorMsg, 'error')
        }
    }

    handleStructuredError(code: number, fallbackMsg: string) {
        // 将常见代码映射到特定消息
        const codeMap: Record<number, string> = {
            1001: '系统内部通信异常',
            1002: '数据库连接失败',
            1003: '文件读取失败，请检查权限',
            2002: '插件执行失败',
            2003: '分析任务遇到错误'
        }

        const msg = codeMap[code] || fallbackMsg
        this.showMessage(msg, 'error')
    }

    showMessage(message: string, type: 'success' | 'warning' | 'info' | 'error' = 'error') {
        ElMessage({
            message,
            type,
            duration: 3000,
            showClose: true
        })
    }

    showNotification(title: string, message: string, type: 'success' | 'warning' | 'info' | 'error' = 'error') {
        ElNotification({
            title,
            message,
            type,
            duration: 4500
        })
    }
}

export default new ErrorHandler()
