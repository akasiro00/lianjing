/**
 * @file index.ts
 * @description 数据清洗工具集导出入口
 * @author xq
 * @date 2025-01-16 12:35:00
 */

import DateTimeCleaner from './DateTimeCleaner';
import CurrencyCleaner from './CurrencyCleaner';
import IDCardCleaner from './IDCardCleaner';
import PhoneCleaner from './PhoneCleaner';
import AddressCleaner from './AddressCleaner';
import TransactionTypeCleaner from './TransactionTypeCleaner';

export {
    DateTimeCleaner,
    CurrencyCleaner,
    IDCardCleaner,
    PhoneCleaner,
    AddressCleaner,
    TransactionTypeCleaner
};

export interface DataCleaner {
    clean(value: any, options?: any): any | null;
}

/**
 * 根据字段类型自动选择清洗器
 * @param {string} fieldType - 字段类型
 * @returns {Object|null} 对应的清洗器
 */
export function getCleanerForType(fieldType: string): DataCleaner | null {
    const cleanerMap: Record<string, DataCleaner> = {
        'datetime': DateTimeCleaner,
        'date': DateTimeCleaner,
        'time': DateTimeCleaner,
        'timestamp': DateTimeCleaner,
        'currency': CurrencyCleaner,
        'money': CurrencyCleaner,
        'amount': CurrencyCleaner,
        'decimal': CurrencyCleaner,
        'idcard': IDCardCleaner,
        'id_card': IDCardCleaner,
        'identity': IDCardCleaner,
        'phone': PhoneCleaner,
        'mobile': PhoneCleaner,
        'tel': PhoneCleaner,
        'address': AddressCleaner,
        'location': AddressCleaner,
        'province': AddressCleaner,
        'city': AddressCleaner,
        'transaction_type': TransactionTypeCleaner
    };

    return cleanerMap[fieldType?.toLowerCase()] || null;
}

/**
 * 批量清洗数据
 * @param {Object[]} rows - 数据行数组
 * @param {Object} fieldConfigs - 字段配置 { fieldName: 'type' }
 * @returns {Object[]} 清洗后的数据
 */
export function cleanRows(rows: any[], fieldConfigs: Record<string, string>): any[] {
    return rows.map(row => {
        const cleanedRow = { ...row };

        for (const [field, type] of Object.entries(fieldConfigs)) {
            if (cleanedRow[field] !== undefined && cleanedRow[field] !== null) {
                const cleaner = getCleanerForType(type);
                if (cleaner) {
                    const cleaned = cleaner.clean(cleanedRow[field]);
                    if (cleaned !== null) {
                        cleanedRow[field] = cleaned;
                    }
                }
            }
        }

        return cleanedRow;
    });
}

/**
 * 根据字段名自动推断清洗器类型
 * @param {string} fieldName - 字段名
 * @returns {string|null} 推断的类型
 */
export function inferCleanerType(fieldName: string): string | null {
    const name = fieldName.toLowerCase();

    if ((name.includes('type') && (name.includes('trans') || name.includes('jiao'))) || name.includes('借贷') || name.includes('direction')) {
        return 'transaction_type';
    }

    // 日期时间类
    if (name.includes('time') || name.includes('date') || name.includes('日期') || name.includes('时间')) {
        return 'datetime';
    }

    // 金额类
    if (name.includes('amount') || name.includes('money') || name.includes('金额') ||
        name.includes('balance') || name.includes('余额') || name.includes('price') ||
        name.includes('价格') || name.includes('费用') || name.includes('收入') || name.includes('支出')) {
        return 'currency';
    }

    // 身份证类
    if (name.includes('idcard') || name.includes('id_card') || name.includes('身份证') ||
        name.includes('identity') || name.includes('证件号')) {
        return 'idcard';
    }

    // 电话类
    // "号码"需排除卡/账/证件类字段（如"卡号码""账户号码"），否则银行卡号会被电话清洗器
    // 误处理（剥 86 前缀、限长）导致号码损坏
    if (name.includes('phone') || name.includes('mobile') || name.includes('电话') ||
        name.includes('手机') || name.includes('contact') ||
        (name.includes('号码') && !name.includes('卡') && !name.includes('账') && !name.includes('证'))) {
        return 'phone';
    }

    // 地址类
    if (name.includes('address') || name.includes('location') || name.includes('地址') ||
        name.includes('住址') || name.includes('省') || name.includes('市') || name.includes('区')) {
        return 'address';
    }

    return null;
}

