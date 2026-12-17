/**
 * @file index.ts
 * @description Electron 主进程类型定义文件，定义核心数据结构接口
 * @author xq
 * @date 2025-01-16 13:30:00
 */

export interface IProfile {
    id?: number;
    case_id?: number;
    entity_type: 'person' | 'company' | 'other';
    name?: string | null;
    id_card?: string | null;
    credit_code?: string | null;
    gender?: string | null; // '男' | '女' | '未知'
    birth_date?: string | null;
    province?: string | null;
    photo_path?: string | null;

    // 在数据库中存储为 JSON 字符串，但在内存中如果已解析则作为数组处理
    phones?: string[] | string;
    addresses?: string[] | string;
    accounts?: string[] | string;
    vehicles?: string[] | string;
    properties?: string[] | string;
    companies?: string[] | string;
    passports?: string[] | string;

    driver_license?: Record<string, any> | string; // 对象详情

    extra_data?: Record<string, any> | string;

    source_table?: string;
    source_id?: number;
    tags?: string[] | string;

    created_at?: string;
    updated_at?: string;
}

export interface IRelationship {
    id?: number;
    case_id?: number;
    source_identifier: string;
    target_name: string;
    target_identifier: string;
    relation_type: string;
    weight: number;
    details?: Record<string, any> | string;

    created_at?: string;
    updated_at?: string;
}

export interface ITimelineEvent {
    id?: number;
    case_id?: number;
    identifier: string;
    event_time: string;
    event_type: string;
    description: string;
    related_id?: string;
    source_table: string;
    source_id: number;
    details?: string; // JSON 字符串
}

export interface IEntitySearchOptions {
    entity_type?: string;
    name?: string;
    id_card?: string;
    page?: number;
    pageSize?: number;
}

export interface IPCResponse<T = any> {
    success: boolean;
    data?: T;
    message?: string;
    error?: {
        code?: string;
        message: string;
        stack?: string;
    };
    items?: T[]; // 用于分页
    total?: number; // 用于分页

    // 导入特定字段
    importedCount?: number;
    duplicateCount?: number;
    skippedCount?: number;
    skippedReasons?: string[];
    validationErrors?: any[];
    needConfirm?: boolean;
}
