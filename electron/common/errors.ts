/**
 * @file errors.ts
 * @description 定义应用错误码枚举 ErrorCode 和错误接口 AppError，用于规范化错误类型。
 */

export enum ErrorCode {
    // 系统错误 (1000-1999)
    /** 未知系统错误 */
    UNKNOWN_ERROR = 1000,
    /** IPC通信失败 */
    IPC_ERROR = 1001,
    /** 数据库连接失败 */
    DB_CONNECTION_FAILED = 1002,
    /** 文件读取失败 */
    FILE_READ_ERROR = 1003,
    /** 文件写入失败 */
    FILE_WRITE_ERROR = 1004,

    // 业务逻辑错误 (2000-2999)
    /** 参数无效 */
    INVALID_PARAMS = 2000,
    /** 数据配置错误 (DataConfig.json) */
    DATA_CONFIG_ERROR = 2001,
    /** 插件执行失败 (超时或报错) */
    PLUGIN_EXECUTION_FAILED = 2002,
    /** 分析任务失败 */
    ANALYSIS_FAILED = 2003,

    // 权限/安全错误 (3000-3999)
    /** 访问拒绝 (权限不足) */
    ACCESS_DENIED = 3000,
    /** 签名验证失败 */
    SIGNATURE_INVALID = 3001
}

export interface AppError {
    code: ErrorCode;
    message: string;
    details?: any;
    timestamp?: string;
}
