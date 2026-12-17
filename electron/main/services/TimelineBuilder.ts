/**
 * @file TimelineBuilder.ts
 * @description 时间轴构建器，负责构建实体的时间轴（交易、通话、出行等）
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
import * as logger from '../utils/logger';
import { getContainer, getTypes } from '../di/lazyContainer';
import { DataConfigService } from './DataConfigService';

import { injectable } from 'inversify';

/**
 * TimelineBuilder
 * 负责构建实体的时间轴（交易、通话、出行等）
 */
@injectable()
export class TimelineBuilder {

    /**
     * 构建时间轴入口 (Facade)
     * @param {Object} knex 
     */
    static async build(knex: Knex): Promise<void> {
        logger.info('[TimelineBuilder] Starting build process...');
        try {
            await this.buildBankEvents(knex);
            await this.buildCallEvents(knex);
            await this.buildAccommodationEvents(knex);
            await this.buildRailwayEvents(knex);
            await this.buildFlightEvents(knex);
            logger.info('[TimelineBuilder] Build process completed.');
        } catch (error) {
            logger.error('[TimelineBuilder] Build process failed', error);
        }
    }

    /**
     * 构建银行交易事件
     * @param {Object} knex 
     */
    static async buildBankEvents(knex: Knex): Promise<void> {
        // 理想情况下使用 DataConfig 查找，但由于需要 DataConfig 导入，目前回退到默认值
        // 假设默认值：bank_transactions
        const table = 'bank_transactions';
        const hasTable = await knex.schema.hasTable(table);
        if (!hasTable) return;

        // 检查列以确保安全
        const cols = await knex(table).columnInfo();

        // 从 DataConfig 动态解析字段
        const config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
        const bankFields = config.bank?.fields || [];
        const getConfigKey = (key: string, type?: string) => bankFields.find((f: any) => f.key === key || (type && f.type === type))?.key;

        const k_card = getConfigKey('card_number');
        const k_time = getConfigKey('transaction_time', 'datetime');
        const k_amount = getConfigKey('amount', 'decimal');
        const k_opp = getConfigKey('opponent_name');
        const k_summary = getConfigKey('summary');
        const configFlagField = bankFields.find((f: any) => f.type === 'transaction_type')?.key;

        // 如果配置缺失 (或为了匹配 DB 实际情况，如果迁移关闭)，则使用标准键作为回退名称
        const c_card = (k_card && (cols as any)[k_card]) ? k_card : ((cols as any).card_number ? 'card_number' : ((cols as any).account ? 'account' : null));
        const c_time = (k_time && (cols as any)[k_time]) ? k_time : ((cols as any).transaction_time ? 'transaction_time' : 'time');
        const c_amount = (k_amount && (cols as any)[k_amount]) ? k_amount : ((cols as any).amount ? 'amount' : 'money');

        // 优先级：配置字段 > debit_credit_flag > transaction_type
        let c_type = null;
        if (configFlagField && (cols as any)[configFlagField]) {
            c_type = configFlagField;
        } else if ((cols as any).debit_credit_flag) {
            c_type = 'debit_credit_flag';
        } else if ((cols as any).transaction_type) {
            c_type = 'transaction_type';
        }

        const c_opponent = (k_opp && (cols as any)[k_opp]) ? k_opp : ((cols as any).opponent_name ? 'opponent_name' : ((cols as any).counterparty_name ? 'counterparty_name' : null));
        const c_summary = (k_summary && (cols as any)[k_summary]) ? k_summary : ((cols as any).summary ? 'summary' : 'digest');

        if (!(cols as any)[c_card] || !(cols as any)[c_time]) return; // 最低要求

        // 插入银行流水到 timeline
        const typeCol = c_type || "''";
        const oppCol = c_opponent || "''";

        // Idempotency: Delete existing records for this source table
        await knex('profile_timeline').where('source_table', table).delete();

        await knex.raw(`
            INSERT INTO profile_timeline (identifier, event_time, event_type, event_summary, location, source_table, source_id)
            SELECT 
                ${c_card}, 
                ${c_time}, 
                'bank', 
                CASE 
                    WHEN ${typeCol} IN ('借', '出', '支出') THEN '支出 ' || ${c_amount} || ' (对方: ' || IFNULL(${oppCol}, '未知') || ')'
                    ELSE '收入 ' || ${c_amount} || ' (对方: ' || IFNULL(${oppCol}, '未知') || ')'
                END,
                bank_name,
                '${table}',
                id
            FROM ${table}
            WHERE ${c_card} IS NOT NULL AND ${c_time} IS NOT NULL
        `);

        logger.info(`[TimelineBuilder] Built bank events`);
    }

    /**
     * 构建通话记录事件
     * @param {Object} knex 
     */
    static async buildCallEvents(knex: Knex): Promise<void> {
        const config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
        const table = config.call?.table || 'call_logs';
        const hasTable = await knex.schema.hasTable(table);
        if (!hasTable) {
            // 尝试旧名称
            if (await knex.schema.hasTable('call_records')) {
                return this.buildCallEventsLegacy(knex, 'call_records');
            }
            return;
        }

        const cols = await knex(table).columnInfo();

        // 动态解析字段
        const callFields = config.call?.fields || [];
        const getCallField = (key: string, type?: string) => callFields.find((f: any) => f.key === key || (type && f.type === type))?.key;

        const k_phone = getCallField('phone');
        const k_time = getCallField('call_time', 'datetime');
        const k_duration = getCallField('duration'); // 'integer'
        const k_other = getCallField('other_number');
        const k_type = getCallField('call_type');
        const k_loc = getCallField('location');

        const c_phone = (k_phone && cols[k_phone]) ? k_phone : (cols.phone ? 'phone' : null);
        const c_time = (k_time && cols[k_time]) ? k_time : (cols.call_time ? 'call_time' : (cols.start_time ? 'start_time' : null));

        if (!c_phone || !c_time) return;

        const c_duration = (k_duration && cols[k_duration]) ? k_duration : (cols.duration ? 'duration' : '0');
        const c_other = (k_other && cols[k_other]) ? k_other : (cols.other_number ? 'other_number' : (cols.opponent_number ? 'opponent_number' : "''"));
        const c_type = (k_type && cols[k_type]) ? k_type : (cols.call_type ? 'call_type' : "''");
        const c_loc = (k_loc && cols[k_loc]) ? k_loc : (cols.location ? 'location' : "''");



        // Idempotency
        await knex('profile_timeline').where('source_table', table).delete();

        // 插入通话记录到 timeline
        await knex.raw(`
            INSERT INTO profile_timeline (identifier, event_time, event_type, event_summary, location, source_table, source_id)
            SELECT 
                ${c_phone}, 
                ${c_time}, 
                'call', 
                '通话 (' || IFNULL(${c_type}, '') || ') ' || IFNULL(${c_duration}, 0) || '秒 (对方: ' || ${c_other} || ')',
                ${c_loc},
                '${table}',
                id
            FROM ${table}
            WHERE ${c_phone} IS NOT NULL AND ${c_time} IS NOT NULL
        `);

        logger.info(`[TimelineBuilder] Built call events`);
    }

    // 如果需要，用于旧版的助手，但假设我们坚持使用新模式
    static async buildCallEventsLegacy(knex: Knex, table: string): Promise<void> {
        await knex.raw(`
            INSERT INTO profile_timeline (identifier, event_time, event_type, event_summary, location, source_table, source_id)
            SELECT 
                phone, 
                start_time, 
                'call', 
                '通话 ' || duration || '秒',
                location,
                '${table}',
                id
            FROM ${table}
            WHERE phone IS NOT NULL
        `);
    }

    /**
     * 构建住宿事件
     */
    static async buildAccommodationEvents(knex: Knex): Promise<void> {
        const table = 'accommodation_logs';
        // 跳过 hasTable 检查以避免事务可见性问题
        // if (!await knex.schema.hasTable(table)) return;

        try {
            await knex('profile_timeline').where('source_table', table).delete();

            await knex.raw(`
                INSERT INTO profile_timeline (identifier, event_time, event_type, event_summary, location, source_table, source_id)
                SELECT 
                    id_card, 
                    check_in_time, 
                    'hotel', 
                    '入住 ' || IFNULL(hotel_name, '未知旅店'),
                    address,
                    '${table}',
                    id
                FROM ${table}
                WHERE id_card IS NOT NULL AND check_in_time IS NOT NULL
            `);
            logger.info(`[TimelineBuilder] Built accommodation events`);
        } catch (e: any) {
            // 忽略 "no such table" 错误，记录其他错误
            if (!e.message.includes('no such table')) {
                logger.error(`[TimelineBuilder] Failed to build accommodation events`, e);
            }
        }
    }

    /**
     * 构建铁路出行事件
     */
    static async buildRailwayEvents(knex: Knex): Promise<void> {
        const table = 'railway_records';

        try {
            await knex('profile_timeline').where('source_table', table).delete();

            await knex.raw(`
                INSERT INTO profile_timeline (identifier, event_time, event_type, event_summary, location, source_table, source_id)
                SELECT 
                    id_card, 
                    departure_time, 
                    'train', 
                    '乘坐 ' || IFNULL(train_number, '') || ' 从 ' || IFNULL(departure_station, '') || ' 到 ' || IFNULL(arrival_station, ''),
                    departure_station,
                    '${table}',
                    id
                FROM ${table}
                WHERE id_card IS NOT NULL AND departure_time IS NOT NULL
            `);
            logger.info(`[TimelineBuilder] Built railway events`);
        } catch (e: any) {
            if (!e.message.includes('no such table')) {
                logger.error(`[TimelineBuilder] Failed to build railway events`, e);
            }
        }
    }

    /**
     * 构建航班出行事件
     */
    static async buildFlightEvents(knex: Knex): Promise<void> {
        // 出发记录
        const depTable = 'flight_departure_records';
        try {
            await knex('profile_timeline').where('source_table', depTable).delete();

            await knex.raw(`
                INSERT INTO profile_timeline (identifier, event_time, event_type, event_summary, location, source_table, source_id)
                SELECT 
                    id_card, 
                    departure_time, 
                    'flight', 
                    '乘坐航班 ' || IFNULL(flight_number, '') || ' 从 ' || IFNULL(departure_airport, '') || ' 到 ' || IFNULL(arrival_airport, ''),
                    departure_airport,
                    '${depTable}',
                    id
                FROM ${depTable}
                WHERE id_card IS NOT NULL AND departure_time IS NOT NULL
            `);
        } catch (e) { }

        // 预订记录 (使用 flight_time 作为事件时间)
        const bookTable = 'flight_booking_records';
        try {
            await knex('profile_timeline').where('source_table', bookTable).delete();

            await knex.raw(`
                INSERT INTO profile_timeline (identifier, event_time, event_type, event_summary, location, source_table, source_id)
                SELECT 
                    id_card, 
                    departure_time, 
                    'flight', 
                    '预订航班 ' || IFNULL(flight_number, '') || ' 从 ' || IFNULL(departure_airport, '') || ' 到 ' || IFNULL(arrival_airport, ''),
                    departure_airport,
                    '${bookTable}',
                    id
                FROM ${bookTable}
                WHERE id_card IS NOT NULL AND departure_time IS NOT NULL
            `);
        } catch (e) { }
        logger.info(`[TimelineBuilder] Built flight events`);
    }
}

export default TimelineBuilder;
