/**
 * @file ProfileMerger.ts
 * @description 档案合并工具，负责合并两个档案的数据
 * @author xq
 * @date 2025-01-16 12:40:00
 */
import { IProfile } from '../../types';
import { IDCardCleaner } from '../cleaners';

export class ProfileMerger {

    /**
     * 将源档案合并到目标档案中（内存中）
     * @param target 现有的档案（将被修改）
     * @param source 要合并的新档案数据
     * @returns 仅包含已更改字段的更新对象
     */
    public static merge(target: Partial<IProfile>, source: Partial<IProfile>): Partial<IProfile> {
        const updates: any = {};

        // 1. 合并数组字段
        const arrayFields = ['phones', 'accounts', 'addresses', 'vehicles', 'properties', 'companies', 'passports', 'tags'];
        for (const field of arrayFields) {
            const targetVal = target[field as keyof IProfile];
            const sourceVal = source[field as keyof IProfile];

            const targetArr = this.safeParseJson(targetVal, []);
            const sourceArr = this.safeParseJson(sourceVal, []);

            if (sourceArr.length > 0) {
                const merged = Array.from(new Set([...targetArr, ...sourceArr]));
                if (merged.length > targetArr.length) {
                    updates[field] = JSON.stringify(merged);
                    // 原地更新目标以反映最新状态
                    (target as any)[field] = updates[field];
                }
            }
        }

        // 2. 填充缺失的标量字段
        if (!target.gender && source.gender) { updates.gender = source.gender; target.gender = source.gender; }
        if (!target.birth_date && source.birth_date) { updates.birth_date = source.birth_date; target.birth_date = source.birth_date; }
        if (!target.province && source.province) { updates.province = source.province; target.province = source.province; }
        if (!target.photo_path && source.photo_path) { updates.photo_path = source.photo_path; target.photo_path = source.photo_path; }
        if (!target.credit_code && source.credit_code) { updates.credit_code = source.credit_code; target.credit_code = source.credit_code; }

        // 3. 合并额外数据
        if (source.extra_data) {
            const targetExtra = this.safeParseJson(target.extra_data, {});
            const sourceExtra = (typeof source.extra_data === 'string' ? JSON.parse(source.extra_data) : source.extra_data) || {};
            let extraChanged = false;

            for (const k in sourceExtra) {
                if (targetExtra[k] !== sourceExtra[k]) {
                    targetExtra[k] = sourceExtra[k];
                    extraChanged = true;
                }
            }

            if (extraChanged) {
                updates.extra_data = JSON.stringify(targetExtra);
                target.extra_data = updates.extra_data;
            }
        }

        return updates;
    }

    private static safeParseJson(val: any, fallback: any = []): any {
        if (!val) return fallback;
        if (Array.isArray(val) || (typeof val === 'object' && val !== null)) return val;

        try {
            const parsed = JSON.parse(val);
            if (typeof parsed === 'string') {
                try {
                    const doubleParsed = JSON.parse(parsed);
                    if (Array.isArray(doubleParsed) || (typeof doubleParsed === 'object' && doubleParsed !== null)) {
                        return doubleParsed;
                    }
                    return [parsed];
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
