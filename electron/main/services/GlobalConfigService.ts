import { injectable } from 'inversify';
import { getMainKnex } from '../database/knex';
import * as logger from '../utils/logger';

@injectable()
export default class GlobalConfigService {
    /**
     * 获取全局配置值
     */
    async getGlobalConfig(key: string, defaultValue: any = null): Promise<any> {
        try {
            const knex = getMainKnex();
            const record = await knex('global_configs').where('key', key).first();
            return record ? record.value : defaultValue;
        } catch (error) {
            logger.error(`Failed to get global config ${key}`, { error });
            return defaultValue;
        }
    }

    /**
     * 设置全局配置值
     */
    async setGlobalConfig(key: string, value: any): Promise<boolean> {
        try {
            const knex = getMainKnex();
            await knex('global_configs')
                .insert({
                    key,
                    value: typeof value === 'object' ? JSON.stringify(value) : String(value),
                    updated_at: knex.fn.now()
                })
                .onConflict('key')
                .merge({
                    value: typeof value === 'object' ? JSON.stringify(value) : String(value),
                    updated_at: knex.fn.now()
                });
            return true;
        } catch (error) {
            logger.error(`Failed to set global config ${key}`, { error });
            return false;
        }
    }

    /**
     * 获取敏感字段列表
     */
    async getSensitiveFields(): Promise<string[]> {
        const DEFAULT_SENSITIVE_FIELDS = [
            'name', 'id_card', 'phone', 'phone_number', 'card_number',
            'opponent_name', 'opponent_account', 'guest_name', 'id_number',
            'passenger_name', 'enterprise_name', 'legal_rep', 'imsi', 'imei',
            'room_number', 'address', 'other_number', 'user_number', 'opp_user_number'
        ];

        try {
            const val = await this.getGlobalConfig('data.security.sensitive_fields');
            if (val) {
                try {
                    const parsed = JSON.parse(val);
                    if (Array.isArray(parsed)) return parsed;
                } catch (e) {
                    logger.warn('Invalid sensitive fields config format, using default');
                }
            } else {
                await this.saveSensitiveFields(DEFAULT_SENSITIVE_FIELDS);
                return DEFAULT_SENSITIVE_FIELDS;
            }
            return DEFAULT_SENSITIVE_FIELDS;
        } catch (error) {
            logger.error('Failed to get sensitive fields', { error });
            return DEFAULT_SENSITIVE_FIELDS;
        }
    }

    /**
     * 保存敏感字段列表
     */
    async saveSensitiveFields(fields: string[]): Promise<boolean> {
        return this.setGlobalConfig('data.security.sensitive_fields', JSON.stringify(fields));
    }
}
