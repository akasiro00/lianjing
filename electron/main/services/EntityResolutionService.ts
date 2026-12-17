/**
 * @file EntityResolutionService.ts
 * @description 实体解析服务，负责从原始数据中提取实体，并利用 ProfileService 进行身份合并
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
import { getContainer, getTypes } from '../di/lazyContainer';
import ProfileService from './ProfileService';
import { DataConfigService } from './DataConfigService';
import * as logger from '../utils/logger';

import { IProfile } from '../types';
import { mapRowToProfile } from './entity-resolution/profileMapping';

/**
 * EntityResolutionService
 * 负责从原始数据中提取实体，并利用 ProfileService 进行身份合并
 * 已重构为基于 DataConfig.json 的配置驱动
 */
import { injectable } from 'inversify';

/**
 * EntityResolutionService
 * 负责从原始数据中提取实体，并利用 ProfileService 进行身份合并
 * 已重构为基于 DataConfig.json 的配置驱动
 */
@injectable()
export class EntityResolutionService {

    /**
     * 从配置中获取表名
     */
    async getTableName(type: string): Promise<string> {
        const config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
        return config[type]?.table || type;
    }

    /**
     * 基于 DataConfig 的通用实体提取
     * 扫描 DataConfig 中所有具有 'entityExtraction' 规则的类型
     */
    async extractAll(knex: Knex, onProgress?: (msg: string, pct: number) => void): Promise<void> {
        const config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
        const types = Object.keys(config);
        const total = types.length;

        for (let i = 0; i < total; i++) {
            const type = types[i];
            const rules = config[type].entityExtraction;
            if (rules) {
                const label = config[type].label || type; // 如果可用则使用中文标签
                if (onProgress) onProgress(`正在提取${label}信息...`, i / total);
                await this.extractByType(knex, type, rules);
            }
        }
    }

    /**
     * 提取特定数据类型的实体
     */
    async extractByType(knex: Knex, type: string, rules: any): Promise<number> {
        const tableName = await this.getTableName(type);
        const hasTable = await knex.schema.hasTable(tableName);

        if (!hasTable) {
            return 0;
        }

        const extractionKeys = Object.keys(rules); // 例如 ['primary', 'company_entity']
        logger.info(`[EntityResolution] Extracting entities from ${tableName} (${type})... Rules: ${extractionKeys.join(', ')}`);

        // 获取列信息以验证字段是否存在并检查敏感性
        const columns = await knex(tableName).columnInfo();
        const columnNames = Object.keys(columns);

        // 准备敏感字段集以进行快速查找
        const sensitiveFields = new Set<string>();
        const config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
        const fieldsConfig = config[type].fields || [];
        fieldsConfig.forEach((f: any) => {
            if (f.sensitive) sensitiveFields.add(f.key);
        });

        // 确定总计数以进行进度跟踪
        const countResult = await knex(tableName).count('* as total').first();
        const totalRows = countResult ? (countResult.total as number) : 0;

        if (totalRows === 0) {
            logger.info(`[EntityResolution] Table ${tableName} is empty.`);
            return 0;
        }

        let processedCount = 0;
        let createdCount = 0;
        const chunkSize = 5000;

        // 分块处理
        for (let offset = 0; offset < totalRows; offset += chunkSize) {
            const rows = await knex(tableName).select('*').limit(chunkSize).offset(offset);

            const batchProfiles: Partial<IProfile>[] = [];
            const rowMap = new Map<string | number, any>(); // 映射 source_id -> 行数据 (如果需要额外的链接信息)

            // 1. 将行映射到档案数据
            for (const row of rows) {
                for (const ruleKey of extractionKeys) {
                    const rule = rules[ruleKey];
                    try {
                        const profileData = mapRowToProfile(row, rule, sensitiveFields);

                        if (profileData) {
                            // logger.debug(`[EntityResolution] Extracted profile: ${profileData.name} (Rule: ${ruleKey})`);
                            profileData.entity_type = rule.entityType || 'person';
                            profileData.source_table = tableName;
                            profileData.source_id = row.id; // 映射回来的关键

                            // 处理 extra_data
                            if (row.extra_data && !profileData.extra_data) {
                                try {
                                    const extra = typeof row.extra_data === 'string' ? JSON.parse(row.extra_data) : row.extra_data;
                                    if (Object.keys(extra).length > 0) {
                                        profileData.extra_data = extra;
                                    }
                                } catch (e) { }
                            }

                            batchProfiles.push(profileData);
                        } else {
                            // logger.debug(`[EntityResolution] Failed to extract profile for row ${row.id} (Rule: ${ruleKey})`);
                        }
                    } catch (e: any) {
                        logger.error(`[EntityResolution] Error processing row ${row.id}: ${e.message}`);
                    }
                }
            }

            if (batchProfiles.length > 0) {
                // 2. 批量创建/更新
                const sourceIdToProfileId = await ProfileService.batchCreateOrUpdate(knex, batchProfiles);

                // 3. 准备链接
                const links: any[] = [];
                for (const profile of batchProfiles) {
                    if (profile.source_id && sourceIdToProfileId.has(profile.source_id)) {
                        const profileId = sourceIdToProfileId.get(profile.source_id)!;
                        links.push({
                            profile_id: profileId,
                            source_table: tableName,
                            source_id: profile.source_id,
                            role: 'owner' // 默认角色
                        });
                        createdCount++;
                    }
                }

                // 4. 批量链接
                if (links.length > 0) {
                    await ProfileService.batchLinkToProfile(knex, links);
                }
            }

            processedCount += rows.length;
            logger.info(`[EntityResolution] Processed ${processedCount}/${totalRows} rows from ${tableName}`);
        }

        logger.info(`[EntityResolution] Completed ${tableName}: Processed ${totalRows} rows, Created/Updated ${createdCount} entities`);
        return createdCount;
    }

    // ========== 用于向后兼容的旧版包装器 ==========

    async extractFromPersonalInfo(knex: Knex): Promise<number> {
        const config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
        const rules = config['personal_info']?.entityExtraction;
        if (!rules) return 0;
        return this.extractByType(knex, 'personal_info', rules);
    }

    async extractFromBankTransactions(knex: Knex): Promise<number> {
        const config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
        const rules = config['bank']?.entityExtraction;
        if (!rules) return 0;
        return this.extractByType(knex, 'bank', rules);
    }



    async extractFromCallRecords(knex: Knex): Promise<number> {
        const config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
        const rules = config['call']?.entityExtraction;
        if (!rules) return 0;
        return this.extractByType(knex, 'call', rules);
    }
}

export default EntityResolutionService;
