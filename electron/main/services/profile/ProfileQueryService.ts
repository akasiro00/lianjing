import { Knex } from 'knex';
import { IProfile, IEntitySearchOptions, IPCResponse } from '../../types';
import ProfileRepository from '../../repositories/ProfileRepository';
import { ProfileGraphService } from '../analysis/ProfileGraphService';
import { IDCardCleaner } from '../cleaners';
import * as logger from '../../utils/logger';
import { ProfileMapper } from '../../database/mappers/ProfileMapper';

import fs from 'fs';
import path from 'path';
import { getProjectRoot } from '../../database/knex';

/**
 * @file ProfileQueryService.ts
 * @description 档案查询服务，提供档案的检索、统计和图谱数据获取功能
 * @author xq
 * @date 2025-01-16 13:05:00
 */
export class ProfileQueryService {

    /**
     * 解析照片路径
     */
    static resolvePhotoPath(knex: Knex, photoPath: string | undefined): string | undefined {
        if (!photoPath) return undefined;
        if (path.isAbsolute(photoPath) || photoPath.startsWith('http')) return photoPath;

        const normalized = photoPath.replace(/\\/g, '/');
        if (normalized.startsWith('resources/')) {
            try {
                const projectRootPath = path.join(getProjectRoot(), photoPath);
                if (fs.existsSync(projectRootPath)) {
                    return projectRootPath;
                }
                const cwdPath = path.join(process.cwd(), photoPath);
                if (fs.existsSync(cwdPath)) {
                    return cwdPath;
                }
                return projectRootPath;
            } catch {
                return path.join(process.cwd(), photoPath);
            }
        }

        // @ts-ignore
        const dbPath = knex.client.connectionSettings.filename || knex.client.connection.filename;
        if (dbPath) {
            const caseDir = path.dirname(path.dirname(dbPath));
            return path.join(caseDir, photoPath);
        }
        return photoPath;
    }

    static async findByIdCard(knex: Knex, idCard: string): Promise<IProfile | undefined> {
        const cleanedIdCard = IDCardCleaner.clean(idCard);
        if (!cleanedIdCard) return undefined;

        let entity = await ProfileRepository.findByIdentifier(cleanedIdCard, knex);
        // Encryption removed
        // if (!entity && !EncryptionService.isEncrypted(cleanedIdCard)) {
        //     const encId = EncryptionService.encryptDeterministic(cleanedIdCard);
        //     entity = await ProfileRepository.findByIdentifier(encId, knex);
        // }

        return entity ? ProfileMapper.toDomain(entity) : undefined;
    }

    static async findByCreditCode(knex: Knex, creditCode: string): Promise<IProfile | undefined> {
        if (!creditCode) return undefined;
        const entity = await ProfileRepository.findByAttribute('credit_code', creditCode.trim().toUpperCase(), knex);
        return entity ? ProfileMapper.toDomain(entity) : undefined;
    }

    static async findByIdentity(knex: Knex, identity: string, type: 'idcard' | 'phone' | 'account' | 'credit_code' = 'idcard'): Promise<IProfile | undefined> {
        if (!identity) return undefined;

        if (type === 'idcard') return this.findByIdCard(knex, identity);
        if (type === 'credit_code') return this.findByCreditCode(knex, identity);

        // 对于手机/账号，我们仍然使用原始查询，因为它是对 JSON 字符串的 LIKE 搜索
        // 我们使用 'like' 因为它们存储为 JSON 数组字符串
        if (type === 'phone' || type === 'account') {
            const column = type === 'phone' ? 'phones' : 'accounts';
            // Search Plaintext
            let profiles = await knex('profile_entities').whereRaw(`${column} LIKE ?`, [`%${identity}%`]).limit(1);

            // Search Encrypted (Removed)
            /*
            if ((!profiles || profiles.length === 0) && !EncryptionService.isEncrypted(identity)) {
                const encIdentity = EncryptionService.encryptDeterministic(identity);
                profiles = await knex('profile_entities').whereRaw(`${column} LIKE ?`, [`%${encIdentity}%`]).limit(1);
            }
            */

            if (profiles && profiles.length > 0) {
                return ProfileMapper.toDomain(profiles[0]);
            }
        }
        return undefined;
    }

    static async getProfile(knex: Knex, profileId: number): Promise<IProfile & { linked_data?: any } | null> {
        const profileEntity = await ProfileRepository.findById(profileId, knex);
        if (!profileEntity) return null;

        const profile = ProfileMapper.toDomain(profileEntity);

        // 获取链接
        const links = await knex('profile_data_links')
            .where('profile_id', profileId)
            .select('source_table', knex.raw('count(*) as count'))
            .groupBy('source_table');

        (profile as any).linked_data = {};
        for (const link of links) {
            (profile as any).linked_data[link.source_table] = link.count;
        }

        profile.photo_path = this.resolvePhotoPath(knex, profile.photo_path || undefined);
        return profile;
    }

    static async searchProfiles(knex: Knex, query: string, options: IEntitySearchOptions = {}): Promise<IPCResponse> {
        const { entity_type, page = 1, pageSize = 20 } = options;
        let builder = knex('profile_entities');

        if (entity_type) builder = builder.where('entity_type', entity_type);

        if (query) {
            // const encQuery = EncryptionService.encryptDeterministic(query);
            builder = builder.where(function () {
                this.where('name', 'like', `%${query}%`)
                    .orWhere('id_card', 'like', `%${query}%`)
                    .orWhere('credit_code', 'like', `%${query}%`)
                    .orWhere('phones', 'like', `%${query}%`);
                // Add Encrypted Exact Matches (Removed)
                // .orWhere('name', encQuery)
                // .orWhere('id_card', encQuery)
                // .orWhere('phones', 'like', `%${encQuery}%`); // For JSON array string
            });
        }

        const totalResult = await builder.clone().count('* as count').first();
        const total = totalResult ? ((totalResult as any).count as number) : 0;

        const items = await builder
            .orderBy('created_at', 'desc')
            .limit(pageSize!)
            .offset((page! - 1) * pageSize!);

        // 批量映射
        const domainItems = items.map(item => {
            const domain = ProfileMapper.toDomain(item);
            domain.photo_path = this.resolvePhotoPath(knex, domain.photo_path || undefined);
            return domain;
        });

        return { success: true, items: domainItems, total };
    }

    static async getProfileStats(knex: Knex, profileId: number): Promise<any[]> {
        return await knex('profile_data_links')
            .where('profile_id', profileId)
            .select('source_table', 'role', knex.raw('count(*) as count'))
            .groupBy('source_table', 'role');
    }

    static async getGraphData(knex: Knex, profileId: number, degree: number = 1): Promise<{ nodes: any[], edges: any[] }> {
        // 委托给现有逻辑
        return ProfileGraphService.getGraphData(knex, profileId, degree);
    }
}
