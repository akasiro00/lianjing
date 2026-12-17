/**
 * @file BaseRepository.ts
 * @description 基础仓储类，提供通用的数据库操作方法（CRUD）
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
import { getCaseKnex, getMainKnex } from '../database/knex';
import { ErrorCode } from '../../common/errors';

export abstract class BaseRepository<T> {
    protected abstract tableName: string;
    protected useMainDb: boolean = false;

    constructor(useMainDb: boolean = false) {
        this.useMainDb = useMainDb;
    }

    protected getKnex(context: string | Knex): Knex {
        if (typeof context === 'string') {
            throw new Error("仓储层需要 Knex 实例。不支持直接传递 caseId（需要同步上下文）");
        }
        return context; // 这已经是一个 Knex 实例或事务
    }

    async findAll(context: string | Knex): Promise<T[]> {
        try {
            return await this.getKnex(context)(this.tableName).select('*');
        } catch (error: any) {
            throw this.handleError(error);
        }
    }

    async findById(id: number | string, context: string | Knex): Promise<T | undefined> {
        try {
            return await this.getKnex(context)(this.tableName).where('id', id).first();
        } catch (error: any) {
            throw this.handleError(error);
        }
    }

    async create(data: Partial<T>, context: string | Knex): Promise<number[]> {
        try {
            return await this.getKnex(context)(this.tableName).insert(data);
        } catch (error: any) {
            throw this.handleError(error);
        }
    }

    async update(id: number | string, data: Partial<T>, context: string | Knex): Promise<number> {
        try {
            return await this.getKnex(context)(this.tableName).where('id', id).update(data);
        } catch (error: any) {
            throw this.handleError(error);
        }
    }

    async delete(id: number | string, context: string | Knex): Promise<number> {
        try {
            return await this.getKnex(context)(this.tableName).where('id', id).delete();
        } catch (error: any) {
            throw this.handleError(error);
        }
    }

    protected handleError(error: any): any {
        // 透传已有的结构化错误
        if (error.code) return error;

        // 包装数据库错误
        return {
            code: ErrorCode.DB_CONNECTION_FAILED,
            message: `数据库操作失败: ${error.message || error}`,
            details: error
        };
    }
}
