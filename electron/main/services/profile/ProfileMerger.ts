/**
 * @file ProfileMerger.ts
 * @description 档案合并器，负责将新数据合并到现有档案中
 * @author xq
 * @date 2025-01-16 13:05:00
 */
import { IProfile } from '../../types';

export class ProfileMerger {

    private static mergeJsonArray(existingJson: string | string[] | undefined, newItems: string | string[] | undefined): string | undefined {
        if (!newItems) return undefined;
        let existingList: string[] = [];
        try {
            if (typeof existingJson === 'string') existingList = JSON.parse(existingJson || '[]');
            else if (Array.isArray(existingJson)) existingList = existingJson;
        } catch (e) { existingList = []; }

        const newList = Array.isArray(newItems) ? newItems : [newItems];
        // Simple deduplication
        const merged = [...new Set([...existingList, ...newList])];
        return JSON.stringify(merged);
    }

    /**
     * 基于新数据生成现有档案的更新对象。
     */
    static merge(existing: IProfile, newData: Partial<IProfile>): Partial<IProfile> {
        const updates: Partial<IProfile> = {};

        // 基础字段：如果现有档案缺失则更新
        if (newData.name && !existing.name) updates.name = newData.name;
        if (newData.gender && !existing.gender) updates.gender = newData.gender;
        if (newData.birth_date && !existing.birth_date) updates.birth_date = newData.birth_date;
        if (newData.province && !existing.province) updates.province = newData.province;
        if (newData.photo_path && !existing.photo_path) updates.photo_path = newData.photo_path;

        // 强 ID：如果缺失则更新（升级档案）
        // 关键：不要用不同的 ID 覆盖现有的 ID（除非我们确定，但这里我们正在合并）
        // 如果现有档案有 ID，保留它。
        if (!existing.id_card && newData.id_card) {
            updates.id_card = newData.id_card;
        }
        if (!existing.credit_code && newData.credit_code) {
            updates.credit_code = newData.credit_code;
        }

        // 数组字段：合并
        const updatedPhones = this.mergeJsonArray(existing.phones, newData.phones);
        if (updatedPhones) updates.phones = updatedPhones as any;

        const updatedAccounts = this.mergeJsonArray(existing.accounts, newData.accounts);
        if (updatedAccounts) updates.accounts = updatedAccounts as any;

        const updatedAddresses = this.mergeJsonArray(existing.addresses, newData.addresses);
        if (updatedAddresses) updates.addresses = updatedAddresses as any;

        const updatedVehicles = this.mergeJsonArray(existing.vehicles, newData.vehicles);
        if (updatedVehicles) updates.vehicles = updatedVehicles as any;

        const updatedProperties = this.mergeJsonArray(existing.properties, newData.properties);
        if (updatedProperties) updates.properties = updatedProperties as any;

        const updatedCompanies = this.mergeJsonArray(existing.companies, newData.companies);
        if (updatedCompanies) updates.companies = updatedCompanies as any;

        const updatedPassports = this.mergeJsonArray(existing.passports, newData.passports);
        if (updatedPassports) updates.passports = updatedPassports as any;

        // 复杂对象
        if (newData.driver_license) {
            updates.driver_license = (typeof newData.driver_license === 'string' ? newData.driver_license : JSON.stringify(newData.driver_license)) as any;
        }

        if (newData.extra_data) {
            let existingExtra = {};
            try {
                existingExtra = typeof existing.extra_data === 'string' ? JSON.parse(existing.extra_data) : (existing.extra_data || {});
            } catch (e) { }

            const newExtra = typeof newData.extra_data === 'string' ? JSON.parse(newData.extra_data) : newData.extra_data;
            updates.extra_data = JSON.stringify({ ...existingExtra, ...newExtra }) as any;
        }

        return updates;
    }
}
