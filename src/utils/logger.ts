/**
 * @file logger.ts
 * @description 前端日志工具类
 * @author xq
 * @date 2025-01-16 13:30:00
 */

// 封装控制台方法以在生产环境中过滤输出。
const isDev = import.meta.env.DEV;

class Logger {
    debug(message: string, ...args: any[]) {
        if (isDev) {
            console.debug(`[DEBUG] ${message}`, ...args);
        }
    }

    info(message: string, ...args: any[]) {
        if (isDev) {
            console.info(`[INFO] ${message}`, ...args);
        }
    }

    warn(message: string, ...args: any[]) {
        // 警告通常足够重要，可以在生产环境中显示，但如果严格要求则可以过滤
        if (isDev) {
            console.warn(`[WARN] ${message}`, ...args);
        }
    }

    error(message: string, ...args: any[]) {
        // 错误总是显示
        console.error(`[ERROR] ${message}`, ...args);
    }
}

export const logger = new Logger();
