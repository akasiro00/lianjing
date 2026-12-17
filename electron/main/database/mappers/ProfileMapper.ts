/**
 * @file ProfileMapper.ts
 * @description 负责 Profile 对象在数据库实体和领域对象之间的转换，主要处理 JSON 字段的序列化与反序列化。
 */

import { IProfile } from '../../types';


/**
 * ProfileMapper
 * 负责 Profile 对象在 数据库(Persistence) 和 内存(Domain) 之间的转换
 * 核心职责：处理 JSON 字段的序列化与反序列化
 */
export class ProfileMapper {

    // 需要进行 JSON 转换的数组字段
    private static readonly ARRAY_FIELDS = [
        'phones',
        'accounts',
        'addresses',
        'vehicles',
        'properties',
        'companies',
        'passports',
        'tags'
    ];

    // 需要进行 JSON 转换的对象字段
    private static readonly OBJECT_FIELDS = [
        'driver_license',
        'extra_data'
    ];

    /**
     * 将数据库实体转换为领域对象 (Raw DB -> Domain)
     */
    static toDomain(entity: any): IProfile {
        if (!entity) return {} as IProfile;

        const profile = { ...entity } as IProfile;

        // 解密核心字段 (已移除加密)
        // if (profile.name) profile.name = EncryptionService.decrypt(profile.name);
        // if (profile.id_card) profile.id_card = EncryptionService.decrypt(profile.id_card);
        // if (profile.credit_code) profile.credit_code = EncryptionService.decrypt(profile.credit_code);

        // 解析数组
        this.ARRAY_FIELDS.forEach(field => {
            let parsed = this.safeParseJson((profile as any)[field], []);
            // 尝试解密数组中的每个元素 (如果是字符串) - 已移除加密
            /*
            if (Array.isArray(parsed)) {
                parsed = parsed.map(item => {
                    if (typeof item === 'string') return EncryptionService.decrypt(item);
                    return item;
                });
            }
            */
            (profile as any)[field] = parsed;
        });

        // 解析对象
        this.OBJECT_FIELDS.forEach(field => {
            (profile as any)[field] = this.safeParseJson((profile as any)[field], {});
        });

        return profile;
    }

    /**
     * 将领域对象转换为数据库实体 (Domain -> Raw DB)
     */
    // 数据库白名单字段
    private static readonly DB_FIELDS = [
        'id', 'name', 'id_card', 'gender', 'birth_date', 'ethnic', 'photo_path',
        'entity_type', 'source_table', 'source_id',
        'phones', 'addresses', 'accounts', 'properties', 'vehicles', 'companies', 'passports',
        'tags', 'extra_data', 'created_at', 'updated_at',
        'driver_license'
    ];

    /**
     * 将领域对象转换为数据库实体 (Domain -> Raw DB)
     */
    static toPersistence(profile: Partial<IProfile>): any {
        const entity: any = {};

        // 严格允许的字段
        this.DB_FIELDS.forEach(field => {
            if ((profile as any)[field] !== undefined) {
                entity[field] = (profile as any)[field];
            }
        });

        // 序列化数组
        this.ARRAY_FIELDS.forEach(field => {
            if (entity[field] !== undefined) {
                const val = entity[field];
                if (typeof val === 'string') {
                    // 辅助：如果看起来不像 JSON 数组，则进行包装
                    if (!val.trim().startsWith('[')) {
                        entity[field] = JSON.stringify([val]);
                    }
                } else {
                    // 确保已序列化
                    entity[field] = JSON.stringify(val);
                }
            }
        });

        // 序列化对象
        this.OBJECT_FIELDS.forEach(field => {
            if (entity[field] !== undefined) {
                if (typeof entity[field] !== 'string') {
                    entity[field] = JSON.stringify(entity[field] || {});
                }
            }
        });

        return entity;
    }

    /**
     * 安全解析 JSON (辅助函数)
     */
    static safeParseJson(val: any, fallback: any = []): any {
        if (val === null || val === undefined) return fallback;
        if (Array.isArray(val) || (typeof val === 'object' && val !== null)) return val;

        try {
            const parsed = JSON.parse(val);
            // 处理双重编码的 JSON 字符串 (遗留数据问题)
            if (typeof parsed === 'string') {
                try {
                    const doubleParsed = JSON.parse(parsed);
                    if (Array.isArray(doubleParsed) || (typeof doubleParsed === 'object' && doubleParsed !== null)) {
                        return doubleParsed;
                    }
                    return Array.isArray(fallback) ? [parsed] : parsed;
                } catch (e) {
                    return Array.isArray(fallback) ? [parsed] : parsed;
                }
            }
            return parsed;
        } catch (e) {
            return fallback;
        }
    }
}
