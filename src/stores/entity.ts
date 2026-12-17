/**
 * @file entity.ts
 * @description 实体（人/企）Pinia Store，管理实体的加载和缓存
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { defineStore } from 'pinia'
import { EntityService, UnifiedEntity } from '@/services/analysis/EntityService'
import { logger } from '@/utils/logger'

interface EntityState {
    entities: UnifiedEntity[];
    loading: boolean;
    lastUpdated: number;
}

export const useEntityStore = defineStore('entity', {
    state: (): EntityState => ({
        entities: [],
        loading: false,
        lastUpdated: 0
    }),

    getters: {
        getEntityById: (state) => (id: string) => {
            return state.entities.find(e => e.id === id);
        },
        personEntities: (state) => state.entities.filter(e => e.type === 'person'),
        companyEntities: (state) => state.entities.filter(e => e.type === 'company'),
    },

    actions: {
        /**
         * 获取案件的实体。如果可用，使用服务缓存。
         */
        async fetchEntities(caseId: number | string) {
            if (!caseId) return;

            // 简单的防抖/缓存检查：如果最近加载过 (< 5s)，除非强制，否则不重新加载
            // if (Date.now() - this.lastUpdated < 5000 && this.entities.length > 0) return;

            this.loading = true;
            try {
                this.entities = await EntityService.getAllEntities(caseId);
                this.lastUpdated = Date.now();
            } catch (error) {
                logger.error('Failed to fetch entities:', error);
            } finally {
                this.loading = false;
            }
        },

        /**
         * 强制从后端刷新（重新运行逻辑）
         */
        async refreshEntities(caseId: number | string) {
            if (!caseId) return;

            this.loading = true;
            try {
                this.entities = await EntityService.refreshEntities(caseId);
                this.lastUpdated = Date.now();
            } catch (error) {
                logger.error('Failed to refresh entities:', error);
            } finally {
                this.loading = false;
            }
        }
    }
})
