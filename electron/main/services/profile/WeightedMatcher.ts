/**
 * @file WeightedMatcher.ts
 * @description 加权匹配器，基于加权评分系统查找最佳匹配档案
 * @author xq
 * @date 2025-01-16 13:05:00
 */
import { Knex } from 'knex';
import * as logger from '../../utils/logger';
import { IProfile } from '../../types';
import { IDCardCleaner } from '../cleaners';

interface MatchScore {
    profile: IProfile;
    score: number;
    reasons: string[];
}

export class WeightedMatcher {
    // 匹配阈值
    private static MATCH_THRESHOLD = 80;

    /**
     * 使用加权评分查找最佳匹配档案
     */
    static async findBestMatch(knex: Knex, data: Partial<IProfile>): Promise<MatchScore | null> {
        const candidates = new Map<number, MatchScore>();

        // 添加分数的辅助函数
        const addScore = (profile: IProfile, score: number, reason: string) => {
            if (!profile.id) return;
            const existing = candidates.get(profile.id) || { profile, score: 0, reasons: [] };
            existing.score += score;
            if (!existing.reasons.includes(reason)) {
                existing.reasons.push(reason);
            }
            candidates.set(profile.id, existing);
        };

        const {
            entity_type = 'person',
            id_card,
            credit_code,
            name,
            phones,
            accounts
        } = data;

        // 1. 强标识符（100 分 - 立即匹配）
        if (entity_type === 'person' && id_card) {
            const cleaned = IDCardCleaner.clean(id_card);
            if (cleaned) {
                const match = await knex('profile_entities').where('id_card', cleaned).first();
                if (match) return { profile: match, score: 100, reasons: ['ID Card Match'] };
            }
        }

        if (entity_type === 'company' && credit_code) {
            const match = await knex('profile_entities').where('credit_code', credit_code).first();
            if (match) return { profile: match, score: 100, reasons: ['Credit Code Match'] };
        }

        // 2. 银行账号（强 - 100 分）
        // 银行账号通常属于一个人（在此上下文中忽略联名账户以简化）
        if (accounts) {
            const accList = this.parseList(accounts);
            for (const acc of accList) {
                if (!acc || acc.length < 5) continue;
                const matches = await knex('profile_entities')
                    .whereRaw('accounts LIKE ?', [`%${acc}%`]);

                for (const m of matches) {
                    addScore(m, 100, `Bank Account Match (${acc})`);
                }
            }
        }

        // 3. 手机号（中等 - 60 分）
        if (phones) {
            const phoneList = this.parseList(phones);
            for (const phone of phoneList) {
                if (!phone || phone.length < 7) continue;
                const matches = await knex('profile_entities')
                    .whereRaw('phones LIKE ?', [`%${phone}%`]);

                for (const m of matches) {
                    addScore(m, 60, `Phone Match (${phone})`);
                }
            }
        }

        // 4. 姓名（弱 - 20 分，但可增强其他项）
        if (name) {
            // 我们只检查已找到的候选人，以避免全表扫描
            // 或者如果我们还没有候选人，我们可以按姓名搜索，但这有风险。
            // 策略：仅使用姓名来提高现有候选人的分数。

            // 但是，如果我们没有候选人，按精确姓名搜索对于“个人”可能是有效的
            // 如果我们想纯粹按姓名合并（有风险）。让我们坚持加分策略。

            for (const [id, candidate] of candidates) {
                if (candidate.profile.name === name) {
                    addScore(candidate.profile, 20, 'Exact Name Match');
                }
            }
        }

        // 5. 评估候选人
        let bestMatch: MatchScore | null = null;
        let maxScore = -1;

        for (const candidate of candidates.values()) {
            // 分数上限为 100
            if (candidate.score > 100) candidate.score = 100;

            if (candidate.score >= this.MATCH_THRESHOLD) {
                if (candidate.score > maxScore) {
                    maxScore = candidate.score;
                    bestMatch = candidate;
                }
            }
        }

        if (bestMatch) {
            logger.debug(`[WeightedMatcher] Found match for ${name || 'Unknown'}: ${bestMatch.profile.name} (Score: ${bestMatch.score}, Reasons: ${bestMatch.reasons.join(', ')})`);
        }

        return bestMatch;
    }

    private static parseList(val: any): string[] {
        if (!val) return [];
        if (Array.isArray(val)) return val;
        try {
            const parsed = JSON.parse(val);
            return Array.isArray(parsed) ? parsed : [String(parsed)];
        } catch (e) {
            return [String(val)];
        }
    }
}
