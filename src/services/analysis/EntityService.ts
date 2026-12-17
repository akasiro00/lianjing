/**
 * @file EntityService.ts
 * @description 统一实体（人物/单位）服务，提供跨模块的标准化实体对象访问
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { logger } from '@/utils/logger';

export const ENTITY_DATA_CHANGED_EVENT = 'entity-data-changed'

/**
 * 统一实体（人物/单位）服务
 * 提供跨模块的标准化实体对象访问
 */

export interface UnifiedEntity {
    id: string; // 标准化字符串 ID (例如 "123" 或 "subject_xyz")
    originalId: number; // 数据库主键
    name: string;
    idCard: string;
    type: 'person' | 'company' | 'unknown';
    accounts: {
        bank: string[];
        phone: string[];
        vehicle: string[];
        person: string[];
        company: string[];
        address: string[];
    };
    tags: string[];
    dataSource: string[];
    raw: any; // 原始档案对象
}

export class EntityService {

    private static _cache = new Map<number | string, UnifiedEntity[]>();

    /**
     * 获取案件下的所有实体（优先读取缓存）
     */
    static async getAllEntities(caseId: number | string): Promise<UnifiedEntity[]> {
        if (!caseId) return [];

        if (this._cache.has(caseId)) {
            return this._cache.get(caseId)!;
        }

        return await this.fetchAndCache(caseId);
    }

    /**
     * 强制刷新实体列表（触发后端重新构建 Profile）
     */
    static async refreshEntities(caseId: number | string): Promise<UnifiedEntity[]> {
        if (!caseId) return [];

        if (window.electronAPI) {
            // 触发后端构建
            logger.info(`[EntityService] Refreshing entities for case ${caseId}...`);
            await window.electronAPI.profile.build(caseId);
        }

        // 使缓存无效并重新获取
        this.clearCache(caseId);
        return await this.fetchAndCache(caseId);
    }

    /**
     * 从后端获取并标准化实体
     */
    private static async fetchAndCache(caseId: number | string): Promise<UnifiedEntity[]> {
        if (!window.electronAPI) return [];

        try {
            const result = await window.electronAPI.profile.getEntities(caseId);
            // 验证结果结构。getEntities 通常返回 { success: true, data: [] } 或仅返回 []，具体取决于 API。
            // 查看 IntelligenceCenter.vue: const entityWrapper = await ...; entities.value = entityWrapper.data || []
            // 所以它返回一个包装对象！

            let profiles = [];
            if (Array.isArray(result)) {
                profiles = result;
            } else if (result && Array.isArray(result.data)) {
                profiles = result.data;
            } else {
                logger.warn('[EntityService] Unexpected response format:', result);
                return [];
            }

            if (!profiles || profiles.length === 0) {
                logger.info('[EntityService] No profiles found.');
                return [];
            }

            const entities = profiles.map((p: any) => this.standardize(p));

            this._cache.set(caseId, entities);
            logger.info(`[EntityService] Loaded ${entities.length} entities.`);
            return entities;

        } catch (e) {
            logger.error('[EntityService] Failed to fetch entities:', e);
            return [];
        }
    }

    /**
     * 标准化单个 Profile 对象
     */
    static standardize(p: any): UnifiedEntity {
        const accounts: {
            bank: string[];
            phone: string[];
            vehicle: string[];
            person: string[];
            company: string[];
            address: string[];
        } = {
            bank: [],
            phone: [],
            vehicle: [],
            person: [],
            company: [],
            address: []
        };

        // 安全解析 JSON 字段
        const parseJson = (field: any) => {
            if (!field) return [];
            try {
                const res = typeof field === 'string' ? JSON.parse(field) : field;
                return Array.isArray(res) ? res : [];
            } catch (e) {
                return [];
            }
        };

        accounts.bank = parseJson(p.accounts);
        accounts.phone = parseJson(p.phones);
        accounts.address = parseJson(p.addresses);

        // 将身份证/统一社会信用代码映射到个人/公司存储桶
        if (p.id_card) {
            if (p.entity_type === 'company') {
                accounts.company.push(p.id_card);
            } else {
                // 个人或未知的默认为个人
                accounts.person.push(p.id_card);
            }
        }

        // 车辆可能位于 extra_data 或专用列中，具体取决于以前的实现
        // 先检查 extra_data
        let extra = {};
        try {
            extra = typeof p.extra_data === 'string' ? JSON.parse(p.extra_data) : (p.extra_data || {});
        } catch (e) { }

        const tags = [];
        if (p.is_key_personnel) tags.push('重点人员');

        return {
            id: String(p.id),
            originalId: p.id,
            name: p.name || '未知',
            idCard: p.id_card || '',
            type: p.entity_type === 'company' ? 'company' : 'person',
            accounts,
            tags,
            dataSource: ['profile'],
            raw: p
        };
    }

    static getById(caseId: number | string, entityId: string): UnifiedEntity | undefined {
        const list = this._cache.get(caseId);
        if (!list) return undefined;
        return list.find(e => e.id === entityId);
    }

    static clearCache(caseId: number | string | null = null) {
        if (caseId) {
            this._cache.delete(caseId);
        } else {
            this._cache.clear();
        }
    }

    static markDataChanged(caseId: number | string) {
        this.clearCache(caseId)
        if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return

        window.dispatchEvent(new CustomEvent(ENTITY_DATA_CHANGED_EVENT, {
            detail: { caseId: String(caseId) },
        }))
    }
}
