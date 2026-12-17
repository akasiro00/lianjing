/**
 * @file SheetOrientationDetector.ts
 * @description 工作表方向检测器，负责检测 Excel 工作表的布局方向（水平表格/垂直表单），
 *              定位表头行，构建字段映射，以及竖版表单的转置提取。
 *              从 ExcelParser.ts 中提取，消除重复的检测逻辑。
 * @author xq
 * @date 2025-01-16 12:50:00
 */

import * as logger from '../../utils/logger';

/** 缓冲行的标准化格式 */
export interface BufferedRow {
    number: number;
    values: any[];
}

/** 方向检测结果 */
export interface OrientationResult {
    isVerticalForm: boolean;
    horizontalMatchCount: number;
    verticalMatchCount: number;
}

/** 表头检测结果 */
export interface HeaderDetectionResult {
    headers: Record<string, string>;
    headerRowIndex: number;
}

/** 字段映射构建结果 */
export interface MappingResult {
    mapping: Record<string, string>;
}

/** 配置上下文：从 DataConfig 中提取的标签和别名 */
export interface ConfigContext {
    configLabels: Set<string>;
    aliases: Map<string, string>;
    typeConfig: any;
}

export class SheetOrientationDetector {

    /**
     * 从 DataConfig 的 typeConfig 构建配置上下文（标签集 + 别名映射）
     */
    static buildConfigContext(typeConfig: any): ConfigContext {
        const configLabels = new Set<string>(typeConfig?.fields?.map((f: any) => f.label) || []);
        const aliases = new Map<string, string>();
        typeConfig?.fields?.forEach((f: any) => {
            Object.values(f.aliases || []).forEach((a: any) => aliases.set(a, f.label));
            aliases.set(f.label, f.label);
            aliases.set(f.key, f.label);
        });
        return { configLabels, aliases, typeConfig };
    }

    /**
     * 检测工作表方向：水平表格 vs 垂直表单
     */
    static detectOrientation(bufferedRows: BufferedRow[], ctx: ConfigContext): OrientationResult {
        const { configLabels, aliases } = ctx;

        // 检查水平匹配（第一行的列是否是已知字段名）
        let horizontalMatchCount = 0;
        if (bufferedRows.length > 0) {
            bufferedRows[0].values.forEach((val: any) => {
                const str = val ? val.toString().trim() : '';
                if (str && (configLabels.has(str) || aliases.has(str))) horizontalMatchCount++;
            });
        }

        // 检查垂直匹配（前 6 列中哪一列包含最多已知字段名）
        let verticalMatchCount = 0;
        let maxMatches = 0;
        for (let colIdx = 1; colIdx <= 6; colIdx++) {
            let matches = 0;
            bufferedRows.forEach(r => {
                const val = r.values[colIdx];
                if (val) {
                    const text = val.toString().trim().replace(/[:：]$/, '');
                    if (configLabels.has(text) || aliases.has(text)) matches++;
                }
            });
            if (matches > maxMatches) {
                maxMatches = matches;
            }
        }
        verticalMatchCount = maxMatches;

        const isVerticalForm = verticalMatchCount > horizontalMatchCount && verticalMatchCount >= 3;

        return { isVerticalForm, horizontalMatchCount, verticalMatchCount };
    }

    /**
     * 从缓冲行中定位最佳表头行
     */
    static detectHeaderRow(bufferedRows: BufferedRow[], ctx: ConfigContext): HeaderDetectionResult {
        const { configLabels, aliases } = ctx;
        let maxHeaderMatches = 0;
        let firstNonEmptyRowIndex = -1;
        let headerRowIndex = -1;
        const headers: Record<string, string> = {};

        const scanLimit = Math.min(bufferedRows.length, 50);
        for (let i = 0; i < scanLimit; i++) {
            const r = bufferedRows[i];
            const hasContent = r.values.some((v: any) => v !== null && v !== undefined && String(v).trim() !== '');
            if (firstNonEmptyRowIndex === -1 && hasContent) firstNonEmptyRowIndex = i;

            let matches = 0;
            r.values.forEach((val: any) => {
                if (!val) return;
                const str = val.toString().trim().replace(/[:：]$/, '');
                if (configLabels.has(str) || aliases.has(str)) matches++;
            });

            if (matches > maxHeaderMatches) {
                maxHeaderMatches = matches;
                headerRowIndex = i;
            }
        }

        if (headerRowIndex === -1) {
            headerRowIndex = firstNonEmptyRowIndex !== -1 ? firstNonEmptyRowIndex : 0;
            logger.warn(`[SheetOrientationDetector] No header detected. Defaulting to row ${headerRowIndex}`);
        }

        // 构建 headers 映射 { colIndex: headerText }
        bufferedRows[headerRowIndex].values.forEach((val: any, idx: number) => {
            if (val) headers[idx] = val.toString().trim().replace(/[:：]$/, '');
        });

        return { headers, headerRowIndex };
    }

    /**
     * 从表头构建字段映射 { fieldKey: headerLabel }
     */
    static buildFieldMapping(
        headers: Record<string, string>,
        typeConfig: any,
        existingMapping?: Record<string, any>
    ): Record<string, string> {
        // 如果已有用户指定的映射，直接使用
        if (existingMapping && Object.keys(existingMapping).length > 0) {
            return existingMapping;
        }

        const mapping: Record<string, string> = {};
        const headersMap = new Map<string, string>();
        Object.values(headers).forEach(h => headersMap.set(h, h));

        if (typeConfig && typeConfig.fields) {
            typeConfig.fields.forEach((f: any) => {
                if (headersMap.has(f.label)) mapping[f.key] = f.label;
                else if (headersMap.has(f.key)) mapping[f.key] = f.key;
                else if (f.aliases) {
                    for (const alias of f.aliases) {
                        if (headersMap.has(alias)) {
                            mapping[f.key] = alias;
                            break;
                        }
                    }
                }
            });
        }

        return mapping;
    }

    /**
     * 从竖版表单的缓冲行中提取转置行数据
     */
    static extractVerticalFormRow(bufferedRows: BufferedRow[], ctx: ConfigContext): any {
        const { configLabels, aliases } = ctx;
        const transposedRow: any = {};

        bufferedRows.forEach((r) => {
            r.values.forEach((val: any, colNumber: number) => {
                if (!val) return;
                const text = val.toString().trim().replace(/[:：]$/, '');
                if (configLabels.has(text) || aliases.has(text)) {
                    const valCell = r.values[colNumber + 1];
                    transposedRow[text] = valCell;
                }
            });
        });

        return transposedRow;
    }

    /**
     * 为竖版表单的转置行构建字段映射
     */
    static buildFormMapping(transposedRow: any, typeConfig: any): Record<string, string> {
        const formMapping: Record<string, string> = {};
        if (typeConfig && typeConfig.fields) {
            typeConfig.fields.forEach((f: any) => {
                if (transposedRow[f.label] !== undefined) formMapping[f.key] = f.label;
                else if (transposedRow[f.key] !== undefined) formMapping[f.key] = f.key;
                else if (f.aliases) {
                    for (const alias of f.aliases) {
                        if (transposedRow[alias] !== undefined) {
                            formMapping[f.key] = alias;
                            break;
                        }
                    }
                }
            });
        }
        return formMapping;
    }
}
