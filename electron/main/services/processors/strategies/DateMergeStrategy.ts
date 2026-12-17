import { CleaningStrategy } from './CleaningStrategy';
import * as logger from '../../../utils/logger';

export class DateMergeStrategy implements CleaningStrategy {
    strategyType: 'extraction' | 'cleaning' = 'extraction';

    canHandle(fieldKey: string, fieldConfig: any, row: any, mapping: any): boolean {
        const excelCol = mapping[fieldKey];
        const fieldType = fieldConfig?.type?.toLowerCase() || '';
        const isDatetimeField = ['datetime', 'date', 'time', 'timestamp'].includes(fieldType);

        // Only handle if it's a datetime field AND mapped to multiple columns
        return isDatetimeField && Array.isArray(excelCol) && excelCol.length > 1;
    }

    clean(value: any, fieldKey: string, fieldConfig: any, row: any, mapping: any): any {
        const excelCol = mapping[fieldKey];
        logger.debug(`[DateMergeStrategy] Merging datetime columns for ${fieldKey}:`, excelCol);

        const values: any[] = [];
        let allNumbers = true;

        for (const col of excelCol) {
            const val = row[col];
            if (val !== undefined && val !== null && String(val).trim() !== '') {
                const numVal = Number(val);
                if (!isNaN(numVal) && String(val).trim() !== '') {
                    values.push(numVal);
                } else {
                    values.push(val);
                    allNumbers = false;
                }
            }
        }

        if (values.length > 0) {
            // Check if any value is too large to be an Excel Serial Date (e.g. > 100,000)
            // 100,000 covers up to year 2173.
            // If we see YYYYMMDD (e.g. 20230101), it's > 100,000.
            const hasLargeInteger = values.some(v => typeof v === 'number' && v >= 100000);
            // 数值求和只对"序列日期 + 小数时间分数"成立（44931 + 0.3958）。
            // 时间列若是 HHmmss 整数（如 93000），相加会得到无法解析的垃圾值，
            // 必须走字符串拼接让 _parseCombinedFormat 按"日期 时间"两段正确解析
            const integerLikeCount = values.filter(v => typeof v === 'number' && v >= 1).length;

            if (allNumbers && !hasLargeInteger && integerLikeCount <= 1) {
                // Excel Date + Time = DateTime (only if they are valid serials)
                const merged = values.reduce((a, b) => a + b, 0);
                logger.debug(`[DateMergeStrategy]   -> Merged Value (Sum): ${merged}`);
                return merged;
            } else {
                // String concatenation fallback
                const merged = values.map(v => String(v).trim()).join(' ');
                logger.debug(`[DateMergeStrategy]   -> Merged Value (String): "${merged}"`);
                return merged;
            }
        }

        return null;
    }
}
