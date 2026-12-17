/**
 * @file DocumentPasswordService.ts
 * @description 全局文档密码管理服务（存储于 cases.db 的 document_passwords 表）
 */

import type { Knex } from 'knex';
import { getMainKnex } from '../database/knex';
import * as logger from '../utils/logger';

export interface DocumentPasswordRecord {
    id: number;
    name: string;
    password: string;
    match_count: number;
    last_used_at: string | null;
    created_at: string;
    updated_at: string;
}

export interface DocumentPasswordInput {
    name: string;
    password: string;
}

function resolveKnex(knexOverride?: Knex): Knex {
    return knexOverride ?? getMainKnex();
}

function isUniqueConstraintError(error: any): boolean {
    const msg = String(error?.message || '');
    return /UNIQUE constraint failed|SQLITE_CONSTRAINT/i.test(msg);
}

function normalizeInput(input: DocumentPasswordInput): DocumentPasswordInput {
    const name = String(input?.name ?? '').trim();
    const password = String(input?.password ?? '');
    if (!name) {
        throw new Error('密码备注名称不能为空');
    }
    if (!password) {
        throw new Error('密码不能为空');
    }
    if (password.length > 255) {
        throw new Error('密码长度不能超过 255 个字符');
    }
    return { name, password };
}

export class DocumentPasswordService {
    static async list(knexOverride?: Knex): Promise<DocumentPasswordRecord[]> {
        const knex = resolveKnex(knexOverride);
        return knex<DocumentPasswordRecord>('document_passwords')
            .select('*')
            .orderBy('match_count', 'desc')
            .orderBy('last_used_at', 'desc')
            .orderBy('id', 'desc');
    }

    static async create(
        input: DocumentPasswordInput,
        knexOverride?: Knex,
    ): Promise<DocumentPasswordRecord> {
        const { name, password } = normalizeInput(input);
        const knex = resolveKnex(knexOverride);
        try {
            const [id] = await knex('document_passwords').insert({
                name,
                password,
                match_count: 0,
                created_at: knex.fn.now(),
                updated_at: knex.fn.now(),
            });
            const created = await knex<DocumentPasswordRecord>('document_passwords')
                .where('id', id)
                .first();
            if (!created) {
                throw new Error('保存密码失败');
            }
            logger.info('[DocumentPassword] Created password entry', { id, name });
            return created;
        } catch (error: any) {
            if (isUniqueConstraintError(error)) {
                throw new Error('该密码已存在，无需重复添加');
            }
            throw error;
        }
    }

    /**
     * 用于导入弹窗“保存到密码管理”：若密码已存在则直接返回现有记录（可选更新非空备注），不报错。
     */
    static async saveIfNotExists(
        input: DocumentPasswordInput,
        knexOverride?: Knex,
    ): Promise<{ record: DocumentPasswordRecord; created: boolean }> {
        const password = String(input?.password ?? '');
        if (!password) {
            throw new Error('密码不能为空');
        }
        const name = String(input?.name ?? '').trim() || '导入时保存的密码';
        const knex = resolveKnex(knexOverride);
        const existing = await knex<DocumentPasswordRecord>('document_passwords')
            .where('password', password)
            .first();
        if (existing) {
            return { record: existing, created: false };
        }
        const record = await this.create({ name, password }, knex);
        return { record, created: true };
    }

    static async update(
        id: number,
        input: DocumentPasswordInput,
        knexOverride?: Knex,
    ): Promise<DocumentPasswordRecord> {
        const { name, password } = normalizeInput(input);
        const knex = resolveKnex(knexOverride);
        try {
            const affected = await knex('document_passwords')
                .where('id', id)
                .update({
                    name,
                    password,
                    updated_at: knex.fn.now(),
                });
            if (!affected) {
                throw new Error('未找到对应的密码记录');
            }
            const updated = await knex<DocumentPasswordRecord>('document_passwords')
                .where('id', id)
                .first();
            if (!updated) {
                throw new Error('未找到对应的密码记录');
            }
            logger.info('[DocumentPassword] Updated password entry', { id, name });
            return updated;
        } catch (error: any) {
            if (isUniqueConstraintError(error)) {
                throw new Error('该密码已存在，请勿重复配置');
            }
            throw error;
        }
    }

    static async remove(id: number, knexOverride?: Knex): Promise<boolean> {
        const knex = resolveKnex(knexOverride);
        const affected = await knex('document_passwords').where('id', id).delete();
        if (affected > 0) {
            logger.info('[DocumentPassword] Deleted password entry', { id });
        }
        return affected > 0;
    }

    static async recordMatch(id: number, knexOverride?: Knex): Promise<void> {
        const knex = resolveKnex(knexOverride);
        try {
            await knex('document_passwords')
                .where('id', id)
                .update({
                    match_count: knex.raw('match_count + 1'),
                    last_used_at: knex.fn.now(),
                    updated_at: knex.fn.now(),
                });
        } catch (error: any) {
            logger.warn('[DocumentPassword] Failed to record password match', {
                id,
                error: error?.message,
            });
        }
    }
}
