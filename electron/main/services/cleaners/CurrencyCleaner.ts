/**
 * @file CurrencyCleaner.ts
 * @description 金额清洗工具，负责将各种金额格式统一为数字
 * @author xq
 * @date 2025-01-16 12:35:00
 */

export interface CurrencyOptions {
    decimals?: number;
}

export interface CurrencyParseResult {
    value: number | null;
    type: string;
    original: any;
}

export default class CurrencyCleaner {
    /**
     * 清洗金额值，统一输出为数字
     */
    static clean(value: any, options: CurrencyOptions = {}): number | null {
        const { decimals = 2 } = options;

        if (value === null || value === undefined || value === '') {
            return null;
        }

        // 如果已经是数字
        if (typeof value === 'number') {
            return this._round(value, decimals);
        }

        // 字符串处理
        if (typeof value === 'string') {
            const result = this._parseString(value.trim());
            if (result !== null) {
                return this._round(result, decimals);
            }
        }

        // console.warn(`[CurrencyCleaner] Unable to parse: ${value}`);
        return null;
    }

    /**
     * 解析金额并返回详细信息
     */
    static parse(value: any): CurrencyParseResult {
        const cleaned = this.clean(value);

        if (cleaned === null) {
            return { value: null, type: 'unknown', original: value };
        }

        // 判断借贷类型
        let type = 'unknown';
        if (typeof value === 'string') {
            const str = value.trim().toLowerCase();
            if (str.includes('借') || str.includes('支') || str.includes('付')
                || str.startsWith('-') || str.startsWith('(')
                || str.startsWith('－') || str.startsWith('−') || str.startsWith('（')) {
                type = 'debit';  // 支出/借方
            } else if (str.includes('贷') || str.includes('收') || str.includes('入')) {
                type = 'credit'; // 收入/贷方
            }
        }

        return {
            value: Math.abs(cleaned),
            type,
            original: value
        };
    }

    /**
     * 验证是否为有效金额
     */
    static isValid(value: any): boolean {
        return this.clean(value) !== null;
    }

    /**
     * 解析字符串金额
     */
    static _parseString(str: string): number | null {
        // 处理空白和特殊字符
        let cleaned = str;

        // 归一化全角/变体符号：全角负号、数学减号、连字符负号 → '-'；全角括号 → 半角；全角加号 → '+'
        // 否则"－1,234.56"经字符过滤后符号丢失，借贷方向被反推为收入
        cleaned = cleaned.replace(/[－−‐]/g, '-').replace(/（/g, '(').replace(/）/g, ')').replace(/＋/g, '+');

        // 移除货币符号
        cleaned = cleaned.replace(/[¥$€£￥]/g, '');

        // 移除"元"、"圆"等单位
        cleaned = cleaned.replace(/[元圆角分]/g, '');

        // 移除千分位逗号
        cleaned = cleaned.replace(/,/g, '');

        // 处理中文数字单位
        cleaned = this._handleChineseUnits(cleaned);

        // 处理括号表示负数: (1234.56) -> -1234.56
        if (/^\([\d.]+\)$/.test(cleaned)) {
            cleaned = '-' + cleaned.replace(/[()]/g, '');
        }

        // 处理借贷标记
        if (/^借\s*/.test(cleaned)) {
            cleaned = '-' + cleaned.replace(/^借\s*/, '');
        } else if (/^贷\s*/.test(cleaned)) {
            cleaned = cleaned.replace(/^贷\s*/, '');
        }

        // 处理支/付/出 标记（通常表示支出）
        if (/^[支付出]\s*/.test(cleaned)) {
            cleaned = '-' + cleaned.replace(/^[支付出]\s*/, '');
        }

        // 处理收/入 标记（通常表示收入）
        if (/^[收入]\s*/.test(cleaned)) {
            cleaned = cleaned.replace(/^[收入]\s*/, '');
        }

        // 移除空格和其他非数字字符（保留负号和小数点）
        cleaned = cleaned.replace(/[^\d.\-]/g, '').trim();

        // 处理多个负号
        const isNegative = (cleaned.match(/-/g) || []).length % 2 === 1;
        cleaned = cleaned.replace(/-/g, '');

        // 验证格式
        if (!/^\d+(\.\d+)?$/.test(cleaned)) {
            return null;
        }

        const num = parseFloat(cleaned);
        return isNegative ? -num : num;
    }

    /**
     * 处理中文数字单位（万、亿）
     */
    static _handleChineseUnits(str: string): string {
        // 匹配: 100万, 1.5亿, 10万元
        let result = str;

        // 处理"亿"
        const yiMatch = result.match(/^([\d.]+)\s*亿/);
        if (yiMatch) {
            const num = parseFloat(yiMatch[1]) * 100000000;
            result = num.toString() + result.substring(yiMatch[0].length);
        }

        // 处理"万"
        const wanMatch = result.match(/^([\d.]+)\s*万/);
        if (wanMatch) {
            const num = parseFloat(wanMatch[1]) * 10000;
            result = num.toString() + result.substring(wanMatch[0].length);
        }

        // 处理"千"
        const qianMatch = result.match(/^([\d.]+)\s*千/);
        if (qianMatch) {
            const num = parseFloat(qianMatch[1]) * 1000;
            result = num.toString() + result.substring(qianMatch[0].length);
        }

        return result;
    }

    /**
     * 四舍五入到指定小数位
     */
    static _round(num: number, decimals: number): number {
        const factor = Math.pow(10, decimals);
        return Math.round(num * factor) / factor;
    }

    /**
     * 格式化金额为显示字符串
     */
    static format(value: any, options: { decimals?: number, thousandsSeparator?: boolean, prefix?: string, suffix?: string } = {}): string {
        const {
            decimals = 2,
            thousandsSeparator = true,
            prefix = '',
            suffix = ''
        } = options;

        if (value === null || value === undefined || isNaN(Number(value))) {
            return '';
        }

        const numVal = Number(value);
        let formatted = numVal.toFixed(decimals);

        if (thousandsSeparator) {
            const parts = formatted.split('.');
            parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
            formatted = parts.join('.');
        }

        return `${prefix}${formatted}${suffix}`;
    }
}
