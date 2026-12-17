/**
 * @file ProfileRepository.ts
 * @description 档案（实体）仓储类，处理人员、公司等实体的数据库操作
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
import { injectable } from 'inversify';
import { getContainer, getTypes } from '../di/lazyContainer';
import * as logger from '../utils/logger';
import { BaseRepository } from './BaseRepository';
import { DataConfigService } from '../services/DataConfigService';


export interface ProfileEntity {
    id?: number;
    name: string;
    entity_type: 'person' | 'company' | 'other';
    id_card?: string;
    credit_code?: string;
    tags?: string; // JSON 数组
    accounts?: string; // JSON 数组
    phones?: string; // JSON 数组
    related_files?: string; // JSON 数组
    created_at?: string;
    updated_at?: string;
    [key: string]: any;
}

export class ProfileRepository extends BaseRepository<ProfileEntity> {
    protected tableName = 'profile_entities';

    constructor() {
        super(false); // 案件专用数据库
    }

    // 主要通过身份证号查找人员
    async findByIdentifier(identifier: string, context: string | Knex): Promise<ProfileEntity | undefined> {
        try {
            return await this.getKnex(context)(this.tableName)
                .where('id_card', identifier)
                .first();
        } catch (error) {
            throw this.handleError(error);
        }
    }

    /**
     * 通过特定属性查找 (辅助方法)
     */
    async findByAttribute(attribute: string, value: string, context: string | Knex): Promise<ProfileEntity | undefined> {
        try {
            return await this.getKnex(context)(this.tableName)
                .where(attribute, value)
                .first();
        } catch (error) {
            throw this.handleError(error);
        }
    }

    /**
     * [Security] Apply encryption based on configuration
     * @deprecated Encryption removed in Phase 0. This method now just returns the profile as is.
     */
    private async processProfileEncryption(profile: Partial<ProfileEntity>): Promise<Partial<ProfileEntity>> {
        // Encryption removed. Returning profile as is.
        return profile;
    }

    async create(data: Partial<ProfileEntity>, context: string | Knex): Promise<number[]> {
        try {
            // const encryptedData = await this.processProfileEncryption(data);
            return await super.create(data, context);
        } catch (error: any) {
            throw this.handleError(error);
        }
    }

    async update(id: number | string, data: Partial<ProfileEntity>, context: string | Knex): Promise<number> {
        try {
            // const encryptedData = await this.processProfileEncryption(data);
            return await super.update(id, data, context);
        } catch (error: any) {
            throw this.handleError(error);
        }
    }

    /**
     * 批量插入或更新 (Upsert)
     */
    async upsert(profiles: ProfileEntity[], context: string | Knex): Promise<void> {
        const knex = this.getKnex(context);
        try {
            await knex.transaction(async (trx) => {
                for (const profile of profiles) {
                    // const p = await this.processProfileEncryption(profile) as ProfileEntity;
                    const p = profile;

                    // 尝试通过唯一键查找现有记录 (使用加密字段)
                    let existing: any = null;
                    if (p.id_card) {
                        existing = await trx(this.tableName).where('id_card', p.id_card).first();
                    } else if (p.credit_code) {
                        existing = await trx(this.tableName).where('credit_code', p.credit_code).first();
                    }

                    if (existing) {
                        await trx(this.tableName)
                            .where('id', existing.id)
                            .update({
                                ...p,
                                updated_at: trx.fn.now()
                            });
                    } else {
                        await trx(this.tableName).insert({
                            ...p,
                            created_at: trx.fn.now(),
                            updated_at: trx.fn.now()
                        });
                    }
                }
            });
        } catch (error) {
            throw this.handleError(error);
        }
    }
}

export default new ProfileRepository();
