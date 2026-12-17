/**
 * @file ProfileMatcher.ts
 * @description 档案匹配器，基于多种策略（身份证、信用代码、手机号、姓名）查找现有档案
 * @author xq
 * @date 2025-01-16 13:05:00
 */
import { Knex } from 'knex';
import { IDCardCleaner } from '../cleaners';
import * as logger from '../../utils/logger';
import { IProfile } from '../../types';
import ProfileRepository from '../../repositories/ProfileRepository';

export class ProfileMatcher {
    /**
     * 查找与提供的数据匹配的现有档案。
     * 策略：
     * 1. 身份证（最强）
     * 2. 信用代码（最强）
     * 3. 手机号 + 姓名（中等）
     * 4. 精确姓名（弱 - 但如果没有其他强标识符则使用）
     */
    static async findMatch(knex: Knex, data: Partial<IProfile>): Promise<IProfile | undefined> {
        const {
            entity_type = 'person',
            id_card,
            credit_code,
            name,
            phones
        } = data;

        let searchIdCard: string | null = null;
        let searchCreditCode: string | null = null;

        // 1. 准备标识符
        if (entity_type === 'person' && id_card) {
            const cleaned = IDCardCleaner.clean(id_card);
            if (cleaned) {
                searchIdCard = cleaned;
            } else if (/^[\dXx]{15,18}$/.test(id_card)) {
                searchIdCard = id_card.trim().toUpperCase();
            }
        } else if (entity_type === 'company' && credit_code) {
            searchCreditCode = credit_code.trim().toUpperCase();
        }

        // 2. 通过强标识符匹配
        if (searchIdCard) {
            const result = await ProfileRepository.findByIdentifier(searchIdCard, knex);
            if (result) {
                logger.debug(`[ProfileMatcher] Found existing profile by ID Card: ${searchIdCard}`);
                return result as unknown as IProfile;
            }
        } else if (searchCreditCode) {
            const result = await ProfileRepository.findByAttribute('credit_code', searchCreditCode, knex);
            if (result) {
                logger.debug(`[ProfileMatcher] Found existing profile by Credit Code: ${searchCreditCode}`);
                return result as unknown as IProfile;
            }
        }

        // 3. 通过手机号 + 姓名匹配（仅限个人）
        if (entity_type === 'person' && phones && phones.length > 0) {
            const phoneList = Array.isArray(phones) ? phones : [phones as string];
            const firstPhone = phoneList[0];
            const matches = await knex('profile_entities')
                .where('entity_type', 'person')
                .whereRaw('phones LIKE ?', [`%${firstPhone}%`])
                .orderBy('updated_at', 'desc')
                .limit(1);

            if (matches && matches.length > 0) {
                const matchAttempt = matches[0] as IProfile;
                // 如果姓名存在且冲突，则不合并
                if (matchAttempt.name && name && matchAttempt.name !== name) {
                    logger.warn(`[ProfileMatcher] Phone match ${firstPhone} but name mismatch: ${matchAttempt.name} vs ${name}. Skipping merge.`);
                } else {
                    logger.debug(`[ProfileMatcher] Matched by phone: ${firstPhone}`);
                    return matchAttempt;
                }
            }
        }

        // 4. 通过精确姓名匹配（仅限个人）
        if (entity_type === 'person' && name) {
            const exactNameMatches = await knex('profile_entities')
                .where('entity_type', 'person')
                .where('name', name)
                .limit(1);

            if (exactNameMatches.length > 0) {
                const existing = exactNameMatches[0] as IProfile;
                logger.debug(`[ProfileMatcher] Matched by exact name: ${name} (ID: ${existing.id})`);
                return existing;
            }
        }

        return undefined;
    }
}
