/**
 * @file IntelligenceAnalyzer.ts
 * @description 智能研判分析器，负责执行多维数据碰撞（如钱人背离、通讯-资金协同等）
 * @author Antigravity
 * @date 2026-02-24
 */

import { Knex } from 'knex';
import * as logger from '../../utils/logger';
import { injectable } from 'inversify';

@injectable()
export class IntelligenceAnalyzer {

    /**
     * 钱人背离检测 (异地用卡检测)
     * 逻辑：如果某账户在 A 城市发生交易，但同时间段该人的行程/住宿显示其在 B 城市，则标记风险。
     */
    async detectMoneyPersonDivergence(knex: Knex, caseId: number): Promise<any[]> {
        logger.info(`[IntelligenceAnalyzer] Running detectMoneyPersonDivergence for case ${caseId}`);
        const risks: any[] = [];

        try {
            // 1. 获取所有银行交易
            const transactions = await knex('bank_transactions')
                .select('id', 'card_number', 'transaction_time', 'bank_name', 'transaction_amount')
                .whereNotNull('transaction_time');

            // 2. 获取核心档案标识符映射 (ID Card -> Account)
            const profiles = await knex('profile_entities').select('id', 'name', 'id_card', 'accounts');
            const accountToIdCardMap = new Map<string, string>();
            for (const p of profiles) {
                try {
                    const accs = typeof p.accounts === 'string' ? JSON.parse(p.accounts) : p.accounts;
                    if (Array.isArray(accs)) {
                        accs.forEach(a => accountToIdCardMap.set(String(a).trim(), p.id_card || ''));
                    }
                } catch (e) { }
            }

            // 3. 预加载所有购票轨迹与住宿数据 (铁路、航班、旅业)
            const travelers = await knex('profile_timeline')
                .whereIn('event_type', ['train', 'flight', 'hotel'])
                .select('identifier', 'event_time', 'location', 'event_summary');

            // 按识别人聚合时间线
            const travelerTimelineMap = new Map<string, any[]>();
            for (const t of travelers) {
                if (!travelerTimelineMap.has(t.identifier)) travelerTimelineMap.set(t.identifier, []);
                travelerTimelineMap.get(t.identifier)!.push(t);
            }

            // 4. 执行碰撞
            for (const tx of transactions) {
                const idCard = accountToIdCardMap.get(String(tx.card_number).trim());
                if (!idCard) continue;

                const personTimeline = travelerTimelineMap.get(idCard);
                if (!personTimeline) continue;

                const txTime = new Date(tx.transaction_time).getTime();
                const txCity = this.extractCity(tx.bank_name || '');

                if (!txCity) continue;

                // 查找同一天/同一时间段是否有背离轨迹
                for (const event of personTimeline) {
                    const eventTime = new Date(event.event_time).getTime();
                    // 允许 4 小时的时间差窗口（考虑到交易延时或行程时长）
                    if (Math.abs(txTime - eventTime) < 4 * 3600 * 1000) {
                        const eventCity = this.extractCity(event.location || event.event_summary || '');

                        if (eventCity && txCity !== eventCity) {
                            risks.push({
                                type: 'money_person_divergence',
                                score: 85,
                                idCard,
                                details: {
                                    transaction: { id: tx.id, time: tx.transaction_time, city: txCity, amount: tx.transaction_amount },
                                    evidence: { time: event.event_time, city: eventCity, summary: event.event_summary }
                                },
                                summary: `[钱人背离] 账户在 ${txCity} 发生交易，但本人迹象出现在 ${eventCity}`
                            });
                            break; // 一个交易只报一个风险点
                        }
                    }
                }
            }

        } catch (error) {
            logger.error('[IntelligenceAnalyzer] detectMoneyPersonDivergence failed', error);
        }

        return risks;
    }

    /**
     * 通讯-资金协同分析
     * 逻辑：检测大额异常交易发生前的“频繁通讯”规律，识别是否受他人指令操作。
     */
    async detectCommunicationTriggeredFlows(knex: Knex, caseId: number): Promise<any[]> {
        logger.info(`[IntelligenceAnalyzer] Running detectCommunicationTriggeredFlows for case ${caseId}`);
        const risks: any[] = [];

        try {
            // 1. 获取大额转账 (金额 > 50,000)
            const largeTransfers = await knex('bank_transactions')
                .select('id', 'card_number', 'transaction_time', 'transaction_amount', 'target_name')
                .where('transaction_amount', '>', 50000)
                .whereNotNull('transaction_time');

            // 2. 获取手机号映射 (Account -> Phone)
            const profiles = await knex('profile_entities').select('id', 'name', 'phones', 'accounts');
            const accountToPhonesMap = new Map<string, string[]>();
            for (const p of profiles) {
                try {
                    const accs = typeof p.accounts === 'string' ? JSON.parse(p.accounts) : p.accounts;
                    const phones = typeof p.phones === 'string' ? JSON.parse(p.phones) : p.phones;
                    if (Array.isArray(accs) && Array.isArray(phones)) {
                        accs.forEach(a => accountToPhonesMap.set(String(a).trim(), phones));
                    }
                } catch (e) { }
            }

            // 3. 预加载通话记录
            const calls = await knex('call_logs')
                .select('phone', 'other_number', 'call_time', 'duration')
                .whereNotNull('call_time');

            // 按手机号聚合通话记录
            const phoneCallsMap = new Map<string, any[]>();
            for (const c of calls) {
                if (!phoneCallsMap.has(c.phone)) phoneCallsMap.set(c.phone, []);
                phoneCallsMap.get(c.phone)!.push(c);
            }

            // 4. 执行协同检测
            for (const tx of largeTransfers) {
                const phones = accountToPhonesMap.get(String(tx.card_number).trim());
                if (!phones) continue;

                const txTime = new Date(tx.transaction_time).getTime();

                for (const phone of phones) {
                    const personCalls = phoneCallsMap.get(phone);
                    if (!personCalls) continue;

                    for (const call of personCalls) {
                        const callTime = new Date(call.call_time).getTime();
                        const diffMinutes = (txTime - callTime) / (60 * 1000);

                        // 捕捉交易前 2 小时内的通讯，特别是 15 分钟内的紧急联络
                        if (diffMinutes > 0 && diffMinutes <= 120) {
                            let score = 60;
                            let severity = '中等';

                            if (diffMinutes <= 15) {
                                score = 90;
                                severity = '极高 (即时触发)';
                            } else if (diffMinutes <= 60) {
                                score = 75;
                                severity = '显著';
                            }

                            risks.push({
                                type: 'communication_triggered_flow',
                                score,
                                details: {
                                    transaction: { id: tx.id, time: tx.transaction_time, amount: tx.transaction_amount, target: tx.target_name },
                                    call: { time: call.call_time, other: call.other_number, duration: call.duration, diffMinutes: Math.round(diffMinutes) }
                                },
                                summary: `[通讯协同] 交易前 ${Math.round(diffMinutes)} 分钟与 ${call.other_number} 通话，疑似受指令操作。风险等级: ${severity}`
                            });
                        }
                    }
                }
            }

        } catch (error) {
            logger.error('[IntelligenceAnalyzer] detectCommunicationTriggeredFlows failed', error);
        }

        return risks;
    }

    private extractCity(text: string): string | null {
        // 简单实现：提取常见的省市关键词
        // 实战中可接入更高级的 NLP 或 城市字典
        const cities = ['北京', '上海', '广州', '深圳', '杭州', '南京', '成都', '重庆', '武汉', '西安', '长沙', '沈阳', '天津', '海口'];
        for (const city of cities) {
            if (text.includes(city)) return city;
        }
        return null;
    }
}

export default new IntelligenceAnalyzer();
