/**
 * @file SubjectService.ts
 * @description 嫌疑人身份聚合服务，从各类数据中提取人员信息并建立"人-账号"映射关系
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { logger } from '@/utils/logger';

/**
 * 嫌疑人身份聚合服务
 * 从各类数据中提取人员信息并建立"人-账号"映射关系
 */

export interface UnifiedSubject {
    id: string;
    name: string;
    idCard: string;
    accounts: {
        bank: string[];
        phone: string[];
        vehicle: string[];
    };
    dataSource: string[];
    [key: string]: any;
}

export class SubjectService {
    /**
     * 从案件数据中提取所有人员及其关联账号
     * @param {string} caseId 案件ID
     * @returns {Promise<Array>} 人员列表
     */
    static async extractSubjects(caseId: number | string): Promise<UnifiedSubject[]> {
        if (!caseId) {
            throw new Error('案件ID不能为空');
        }

        try {
            // 新逻辑: 获取统一的档案实体 (作为事实来源)
            // 这确保了与情报中心视图的一致性。
            if (!window.electronAPI) return [];

            const profiles = await window.electronAPI.profile.getEntities(caseId);

            let profilesList: any[] = [];
            if (Array.isArray(profiles)) {
                profilesList = profiles;
            } else if (profiles && Array.isArray(profiles.data)) {
                profilesList = profiles.data;
            }

            if (!profilesList || profilesList.length === 0) return [];

            // 将档案实体映射到分析主体格式
            const subjects: UnifiedSubject[] = profilesList.map((p: any) => {
                const accounts: { bank: string[]; phone: string[]; vehicle: string[] } = {
                    bank: [],
                    phone: [],
                    vehicle: []
                };

                // 解析银行账户
                if (p.accounts) {
                    try {
                        const accs = JSON.parse(p.accounts);
                        if (Array.isArray(accs)) accounts.bank = accs;
                    } catch (e) { }
                }

                // 解析电话
                if (p.phones) {
                    try {
                        const phones = JSON.parse(p.phones);
                        if (Array.isArray(phones)) accounts.phone = phones;
                    } catch (e) { }
                }

                return {
                    id: String(p.id), // 使用标准 ID
                    name: p.name,
                    idCard: p.id_card,
                    accounts: accounts, // 从档案填充
                    dataSource: ['profile'] // 统一来源
                };
            });

            logger.info(`[SubjectService] Loaded ${subjects.length} subjects from ProfileEngine`);
            return subjects;
        } catch (error) {
            logger.error('[SubjectService] 提取人员失败:', error);
            throw error;
        }
    }

    // 已移除或存根的遗留方法
    static async extractFromBankTransactions(caseId: any) { return []; }
    static async extractFromCallRecords(caseId: any) { return []; }
    static async extractFromPersonnel(caseId: any) { return []; }

    /**
     * 合并不同来源的人员信息
     */
    static mergeSubjects(bankSubjects: UnifiedSubject[], commSubjects: UnifiedSubject[], personSubjects: UnifiedSubject[] = []): UnifiedSubject[] {
        const mergedMap = new Map<string, UnifiedSubject>();

        // 合并助手
        const mergeInto = (target: UnifiedSubject, source: UnifiedSubject) => {
            target.dataSource = [...new Set([...target.dataSource, ...source.dataSource])];

            // 合并电话
            source.accounts.phone.forEach(p => {
                if (!target.accounts.phone.includes(p)) target.accounts.phone.push(p);
            });

            // 合并银行
            source.accounts.bank.forEach(b => {
                if (!target.accounts.bank.includes(b)) target.accounts.bank.push(b);
            });

            // 如果缺失则更新身份证
            if (!target.idCard && source.idCard) {
                target.idCard = source.idCard;
            }
        };

        // 1. 银行主体
        bankSubjects.forEach(s => mergedMap.set(s.name, s));

        // 2. 通讯主体
        commSubjects.forEach(s => {
            if (mergedMap.has(s.name)) {
                mergeInto(mergedMap.get(s.name)!, s);
            } else {
                mergedMap.set(s.name, s);
            }
        });

        // 3. 人员主体
        personSubjects.forEach(s => {
            if (mergedMap.has(s.name)) {
                mergeInto(mergedMap.get(s.name)!, s);
            } else {
                mergedMap.set(s.name, s);
            }
        });

        return Array.from(mergedMap.values());
    }

    /**
     * 生成人员唯一ID
     */
    static generateSubjectId(name: string, idCard: string): string {
        const base = idCard || name;
        return `subject_${this.hashCode(base)}`;
    }

    /**
     * 简单哈希函数
     */
    static hashCode(str: string): string {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // 转换为 32 位整数
        }
        return Math.abs(hash).toString(36);
    }

    static _cache = new Map<number | string, UnifiedSubject[]>();

    static async extractSubjectsWithCache(caseId: number | string): Promise<UnifiedSubject[]> {
        if (this._cache.has(caseId)) {
            return this._cache.get(caseId)!;
        }

        const subjects = await this.extractSubjects(caseId);
        this._cache.set(caseId, subjects);
        return subjects;
    }

    static clearCache(caseId: number | string | null = null) {
        if (caseId) {
            this._cache.delete(caseId);
        } else {
            this._cache.clear();
        }
    }
}
