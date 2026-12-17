/**
 * @file DateTimeCleaner.ts
 * @description 日期时间清洗工具，负责将各种日期格式统一为 YYYY-MM-DD HH:mm:ss
 * @author xq
 * @date 2025-01-16 12:35:00
 */

import * as logger from '../../utils/logger';

export interface DateTimeOptions {
    dateOnly?: boolean;
    timeOnly?: boolean;
}

export default class DateTimeCleaner {
    /**
     * 清洗日期时间值，统一输出格式
     */
    static clean(value: any, options: DateTimeOptions = {}): string | null {
        if (value === null || value === undefined || value === '') {
            return null;
        }

        let date: Date | null = null;

        // 如果是 Date 对象
        if (value instanceof Date) {
            date = value;
        }
        // 如果是数字（可能是Excel序列号或时间戳）
        else if (typeof value === 'number') {
            date = this._parseNumber(value);
            // Patch: Handle YYYYMMDD (8 digits) or HHmmss (6 digits) passed as number
            if (!date) {
                date = this._parseCompactFormat(String(value));
            }
        }
        // 如果是字符串
        else if (typeof value === 'string') {
            const trimmed = value.trim();
            logger.debug(`[DateTimeCleaner] Cleaning string: "${trimmed}"`);

            // 尝试各种格式解析
            date = this._parseStandardFormat(trimmed);
            if (date) logger.debug(`[DateTimeCleaner]   -> Matched StandardFormat`);

            if (!date) {
                date = this._parseSeparatedTimestampFormat(trimmed);
                if (date) logger.debug(`[DateTimeCleaner]   -> Matched SeparatedTimestampFormat`);
            }
            if (!date) {
                date = this._parseChineseFormat(trimmed);
                if (date) logger.debug(`[DateTimeCleaner]   -> Matched ChineseFormat`);
            }
            if (!date) {
                date = this._parseCompactFormat(trimmed);
                if (date) logger.debug(`[DateTimeCleaner]   -> Matched CompactFormat`);
            }
            if (!date) {
                date = this._parseTimeFormat(trimmed); // Add support for HH:mm:ss
                if (date) logger.debug(`[DateTimeCleaner]   -> Matched TimeFormat`);
            }
            if (!date) {
                date = this._parseTimestamp(trimmed);
                if (date) logger.debug(`[DateTimeCleaner]   -> Matched Timestamp`);
            }
            if (!date) {
                date = this._parseNumericString(trimmed);
                if (date) logger.debug(`[DateTimeCleaner]   -> Matched NumericString`);
            }
            if (!date) {
                date = this._parseCombinedFormat(trimmed); // Combine Date + Time
                if (date) logger.debug(`[DateTimeCleaner]   -> Matched CombinedFormat`);
            }
            if (!date) {
                date = this._parseNativeDate(trimmed);
                if (date) logger.debug(`[DateTimeCleaner]   -> Matched NativeDate`);
            }
        }

        if (!date || isNaN(date.getTime())) {
            // console.warn(`[DateTimeCleaner] Unable to parse: ${value}`); 
            // Commenting out explicit warn to reduce noise during import
            return null;
        }

        return this._format(date, options);
    }

    /**
     * 验证日期是否有效
     */
    static isValid(value: any): boolean {
        return this.clean(value) !== null;
    }

    /**
     * 解析数字（Excel序列号或时间戳）
     */
    /**
     * 将"绝对时刻"（epoch/原生解析结果）转换为内部墙钟表示。
     * 本清洗器约定：墙钟时间存放在 Date 的 UTC 字段中（各解析分支用 Date.UTC 构造、_format 用 getUTC* 输出）。
     * epoch 与原生解析得到的是绝对时刻，需按本地时区取墙钟后重编码，否则输出会比真实时间偏移一个时区（中国环境早 8 小时）。
     */
    static _absoluteToWallClock(date: Date): Date {
        return new Date(Date.UTC(
            date.getFullYear(), date.getMonth(), date.getDate(),
            date.getHours(), date.getMinutes(), date.getSeconds()
        ));
    }

    static _parseNumber(num: number): Date | null {
        // Excel序列号通常在 1-73050 范围内（约1900-2100年）
        // 降低上限以避免与HHmmss格式（如93000=09:30:00）冲突
        if (num > 0 && num < 73050) {
            // Excel serial number: days since 1899-12-30
            // Excel有一个bug，认为1900年是闰年，所以需要-1
            const excelEpoch = new Date(Date.UTC(1899, 11, 30));
            // 序列号是浮点数，46023.416666666664 直接换算会得到 09:59:59.999；四舍五入到秒
            const totalSeconds = Math.round(num * 24 * 60 * 60);
            return new Date(excelEpoch.getTime() + totalSeconds * 1000);
        }
        // 10位时间戳（秒）
        else if (num > 1000000000 && num < 10000000000) {
            return this._absoluteToWallClock(new Date(num * 1000));
        }
        // 13位时间戳（毫秒）
        else if (num > 1000000000000 && num < 10000000000000) {
            return this._absoluteToWallClock(new Date(num));
        }
        return null;
    }

    /**
     * 解析标准格式: YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
     */
    static _parseStandardFormat(str: string): Date | null {
        // 匹配: 2023-11-30 09:30:00, 2023/11/30 9:30, 2023.11.30
        const regex = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/;
        const match = str.match(regex);

        if (match) {
            const [, year, month, day, hour = '0', minute = '0', second = '0'] = match;
            return new Date(Date.UTC(
                parseInt(year),
                parseInt(month) - 1,
                parseInt(day),
                parseInt(hour),
                parseInt(minute),
                parseInt(second)
            ));
        }
        return null;
    }

    /**
     * 解析银行导出的混合时间戳: YYYY-MM-DD-HH.mm.ss.ffffff
     * 微秒部分不进入当前秒级标准格式，但不能因此判定交易时间缺失。
     */
    static _parseSeparatedTimestampFormat(str: string): Date | null {
        const regex = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})[-\sT](\d{1,2})[.:](\d{1,2})[.:](\d{1,2})(?:[.:]\d{1,9})?$/;
        const match = str.match(regex);

        if (!match) return null;

        const [, year, month, day, hour, minute, second] = match;
        const y = parseInt(year);
        const mo = parseInt(month);
        const d = parseInt(day);
        const h = parseInt(hour);
        const mi = parseInt(minute);
        const s = parseInt(second);

        if (!this._isValidDate(y, mo, d) || h >= 24 || mi >= 60 || s >= 60) {
            return null;
        }

        return new Date(Date.UTC(y, mo - 1, d, h, mi, s));
    }

    /**
     * 解析中文格式: 2023年11月30日 09时30分00秒
     */
    static _parseChineseFormat(str: string): Date | null {
        // 匹配: 2023年11月30日 09时30分00秒
        const regex = /^(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s*(\d{1,2})时(\d{1,2})分(?:(\d{1,2})秒)?)?$/;
        const match = str.match(regex);

        if (match) {
            const [, year, month, day, hour = '0', minute = '0', second = '0'] = match;
            return new Date(Date.UTC(
                parseInt(year),
                parseInt(month) - 1,
                parseInt(day),
                parseInt(hour),
                parseInt(minute),
                parseInt(second)
            ));
        }
        return null;
    }

    /**
     * 解析紧凑格式: 20231130, 20231130093000
     * Also supports merged format: YYYY-MM-DD HHmmss
     */
    static _parseCompactFormat(str: string): Date | null {
        // 8位数字: YYYYMMDD
        if (/^\d{8}$/.test(str)) {
            const year = parseInt(str.substring(0, 4));
            const month = parseInt(str.substring(4, 6));
            const day = parseInt(str.substring(6, 8));

            if (this._isValidDate(year, month, day)) {
                return new Date(Date.UTC(year, month - 1, day));
            }
        }
        // 14位数字: YYYYMMDDHHmmss
        else if (/^\d{14}$/.test(str)) {
            const year = parseInt(str.substring(0, 4));
            const month = parseInt(str.substring(4, 6));
            const day = parseInt(str.substring(6, 8));
            const hour = parseInt(str.substring(8, 10));
            const minute = parseInt(str.substring(10, 12));
            const second = parseInt(str.substring(12, 14));

            if (this._isValidDate(year, month, day)) {
                return new Date(Date.UTC(year, month - 1, day, hour, minute, second));
            }
        }
        // 5-6位数字: HHmmss or Hmmss
        else if (/^\d{5,6}$/.test(str)) {
            const numVal = parseInt(str, 10);
            // 如果数值在 Excel 日期序列号范围内（1-73050），优先作为序列号处理
            if (numVal > 0 && numVal < 73050) {
                return this._parseNumber(numVal);
            }
            const timeStr = str.padStart(6, '0');
            const hour = parseInt(timeStr.substring(0, 2));
            const minute = parseInt(timeStr.substring(2, 4));
            const second = parseInt(timeStr.substring(4, 6));
            if (hour < 24 && minute < 60 && second < 60) {
                // Use 1970-01-01 as base for pure time
                return new Date(Date.UTC(1970, 0, 1, hour, minute, second));
            }
        }
        // Merged: YYYY-MM-DD HHmmss
        else if (/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})\s+(\d{6})$/.test(str)) {
            const match = str.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})\s+(\d{6})$/);
            if (match) {
                const year = parseInt(match[1]);
                const month = parseInt(match[2]);
                const day = parseInt(match[3]);
                const timePart = match[4];
                const hour = parseInt(timePart.substring(0, 2));
                const minute = parseInt(timePart.substring(2, 4));
                const second = parseInt(timePart.substring(4, 6));

                if (this._isValidDate(year, month, day) && hour < 24 && minute < 60 && second < 60) {
                    return new Date(Date.UTC(year, month - 1, day, hour, minute, second));
                }
            }
        }
        return null;
    }

    /**
     * 解析时间格式: HH:mm:ss, H:m:s
     */
    static _parseTimeFormat(str: string): Date | null {
        // 匹配 HH:mm:ss 或 HH:mm
        const regex = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/;
        const match = str.match(regex);

        if (match) {
            const [, hour, minute, second = '0'] = match;
            const h = parseInt(hour);
            const m = parseInt(minute);
            const s = parseInt(second);

            if (h < 24 && m < 60 && s < 60) {
                // Use 1970-01-01 as base for pure time
                return new Date(Date.UTC(1970, 0, 1, h, m, s));
            }
        }
        return null;
    }

    /**
     * 解析字符串形式的时间戳
     */
    static _parseTimestamp(str: string): Date | null {
        // 10位或13位纯数字字符串
        if (/^\d{10}$/.test(str)) {
            return this._absoluteToWallClock(new Date(parseInt(str) * 1000));
        } else if (/^\d{13}$/.test(str)) {
            return this._absoluteToWallClock(new Date(parseInt(str)));
        }
        return null;
    }

    /**
     * 解析数字字符串（例如 "44609.84"）
     */
    static _parseNumericString(str: string): Date | null {
        // 如果是纯数字（包括浮点数）
        if (/^-?\d+(\.\d+)?$/.test(str)) {
            const num = parseFloat(str);
            return this._parseNumber(num);
        }
        return null;
    }

    /**
     * 解析组合格式: "Time Date" 或 "Date Time"
     * 用于处理映射合并后的字段，支持 HHmmss + ExcelSerial 等奇怪组合
     * 例如: "091101 42123" -> 2015-04-29 09:11:01
     */
    static _parseCombinedFormat(str: string): Date | null {
        const parts = str.split(/\s+/);
        if (parts.length !== 2) return null;

        const p1 = parts[0];
        const p2 = parts[1];

        const parseTime = (s: string) => {
            // HHmmss (compact format) or Hmmss
            if (/^\d{5,6}$/.test(s)) {
                const timeStr = s.padStart(6, '0');
                const h = parseInt(timeStr.substring(0, 2));
                const m = parseInt(timeStr.substring(2, 4));
                const sec = parseInt(timeStr.substring(4, 6));
                if (h < 24 && m < 60 && sec < 60) return { h, m, s: sec };
            }
            // HH:mm:ss or HH:mm (with colons)
            const colonMatch = s.match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/);
            if (colonMatch) {
                const h = parseInt(colonMatch[1]);
                const m = parseInt(colonMatch[2]);
                const sec = colonMatch[3] ? parseInt(colonMatch[3]) : 0;
                if (h < 24 && m < 60 && sec < 60) return { h, m, s: sec };
            }
            return null;
        };

        const parseDate = (s: string) => {
            // Try standard formats first
            let d = this._parseStandardFormat(s);
            if (!d) d = this._parseChineseFormat(s);
            if (!d) d = this._parseCompactFormat(s); // 支持 YYYYMMDD
            if (!d) d = this._parseNumericString(s); // Excel Serial 优先
            // 由于 _parseCompactFormat 可能返回 1970-01-01 纯时间代理对象，如果不拦截会导致纯时间被当做了日期半部
            if (d && d.getUTCFullYear() === 1970 && d.getUTCMonth() === 0 && d.getUTCDate() === 1) {
                return null;
            }
            return d;
        };

        // Strategy 1: P1=Time, P2=Date
        let t = parseTime(p1);
        let d = parseDate(p2);
        if (t && d) {
            d.setUTCHours(t.h, t.m, t.s);
            return d;
        }

        // Strategy 2: P1=Date, P2=Time
        d = parseDate(p1);
        t = parseTime(p2);
        if (t && d) {
            d.setUTCHours(t.h, t.m, t.s);
            return d;
        }

        return null;
    }

    /**
     * 使用原生Date解析（最后尝试）
     */
    static _parseNativeDate(str: string): Date | null {
        const date = new Date(str);
        if (!isNaN(date.getTime())) {
            // 原生解析按本地时区得到绝对时刻，须重编码为墙钟表示，
            // 否则 _format 的 getUTC* 输出会比输入墙钟时间偏移一个时区
            return this._absoluteToWallClock(date);
        }
        return null;
    }

    /**
     * 验证日期有效性
     */
    static _isValidDate(year: number, month: number, day: number): boolean {
        if (year < 1900 || year > 2100) return false;
        if (month < 1 || month > 12) return false;
        if (day < 1 || day > 31) return false;

        // 检查月份天数
        const daysInMonth = new Date(year, month, 0).getDate();
        return day <= daysInMonth;
    }

    /**
     * 格式化日期输出
     */
    static _format(date: Date, options: DateTimeOptions = {}): string {
        const y = date.getUTCFullYear();
        const m = String(date.getUTCMonth() + 1).padStart(2, '0');
        const d = String(date.getUTCDate()).padStart(2, '0');
        const h = String(date.getUTCHours()).padStart(2, '0');
        const mi = String(date.getUTCMinutes()).padStart(2, '0');
        const s = String(date.getUTCSeconds()).padStart(2, '0');

        if (options.dateOnly) {
            return `${y}-${m}-${d}`;
        }
        if (options.timeOnly) {
            return `${h}:${mi}:${s}`;
        }

        // 如果时间全为0，只返回日期
        if (h === '00' && mi === '00' && s === '00') {
            return `${y}-${m}-${d}`;
        }

        return `${y}-${m}-${d} ${h}:${mi}:${s}`;
    }
}
