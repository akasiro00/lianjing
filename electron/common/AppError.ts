/**
 * @file AppError.ts
 * @description 定义应用通用的错误类 AppError，用于统一错误处理和传递上下文信息。
 */

export type ErrorLevel = 'info' | 'warn' | 'error' | 'fatal';

export class AppError extends Error {
    public readonly code: string;
    public readonly level: ErrorLevel;
    public readonly context?: any;
    public readonly isAppError = true;

    constructor(message: string, code: string = 'UNKNOWN_ERROR', level: ErrorLevel = 'error', context?: any) {
        super(message);
        this.name = 'AppError';
        this.code = code;
        this.level = level;
        this.context = context;

        // 恢复原型链以进行 instanceof 检查
        Object.setPrototypeOf(this, new.target.prototype);
    }

    static from(error: unknown): AppError {
        if (error instanceof AppError) {
            return error;
        }
        if (error instanceof Error) {
            return new AppError(error.message, 'INTERNAL_ERROR', 'error', { stack: error.stack });
        }
        return new AppError(String(error), 'UNKNOWN_ERROR');
    }

    static notFound(message: string, context?: any): AppError {
        return new AppError(message, 'NOT_FOUND', 'warn', context);
    }

    static validation(message: string, context?: any): AppError {
        return new AppError(message, 'VALIDATION_ERROR', 'warn', context);
    }

    static system(message: string, context?: any): AppError {
        return new AppError(message, 'SYSTEM_ERROR', 'error', context);
    }
}
