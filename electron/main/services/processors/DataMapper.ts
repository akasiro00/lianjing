/**
 * @file DataMapper.ts
 * @description 数据映射器，负责将原始行数据映射到数据库模式对象
 * @author xq
 * @date 2025-01-16 13:00:00
 */
import { ImportOptions } from '../ImportTypes';
import { applyColumnSplitsToRow, type DataImportColumnSplit } from '../../../common/importColumnSplit';
import {
    resolveDebitCreditMapping,
    toStandardDebitCreditFlag,
    type DataImportDebitCreditMappings,
} from '../../../common/importDebitCreditMapping';
// import DataConfig from '../../../common/DataConfig.json'; // REMOVED
import { inferCleanerType, getCleanerForType } from '../cleaners';

import * as logger from '../../utils/logger';
import { CleaningStrategy } from './strategies/CleaningStrategy';
import { DateMergeStrategy } from './strategies/DateMergeStrategy';
import { NumberCleaningStrategy } from './strategies/NumberCleaningStrategy';
import { CallTypeStrategy } from './strategies/CallTypeStrategy';
import { BankTransactionStrategy } from './strategies/BankTransactionStrategy';
import { recordRawValues } from './rowProvenance';

export interface DataMappingValidationOptions {
    allowAbsentRequiredBankSourceFields?: boolean;
}

export class DataMapper {
    private static strategies: CleaningStrategy[] = [
        new DateMergeStrategy(),
        new CallTypeStrategy(),
        new NumberCleaningStrategy(),
        new BankTransactionStrategy()
    ];

    private static deriveTransactionTimeFromTimestamp(mappedRow: any, rawValues: any, config: any): void {
        const fields = config?.fields || [];
        const hasTransactionTime = fields.some((field: any) => field.key === 'transaction_time');
        const hasTransactionTimestamp = fields.some((field: any) => field.key === 'transaction_timestamp');

        if (!hasTransactionTime || !hasTransactionTimestamp) return;
        if (mappedRow.transaction_time !== undefined && mappedRow.transaction_time !== null && mappedRow.transaction_time !== '') return;

        const timestampValue = rawValues.transaction_timestamp ?? mappedRow.transaction_timestamp;
        if (timestampValue === undefined || timestampValue === null || String(timestampValue).trim() === '') return;

        const dateTimeCleaner = getCleanerForType('datetime');
        const derivedTime = dateTimeCleaner?.clean(timestampValue);
        if (!derivedTime) return;

        mappedRow.transaction_time = derivedTime;
        rawValues.transaction_time = timestampValue;
    }

    private static hasSourceColumn(
        row: Record<string, any>,
        mappedSource: string | string[] | undefined,
        fieldConfig: any,
    ): boolean {
        const candidates = new Set<string>();
        const addCandidate = (value: unknown) => {
            if (typeof value === 'string' && value.trim()) candidates.add(value);
        };

        if (Array.isArray(mappedSource)) mappedSource.forEach(addCandidate);
        else addCandidate(mappedSource);
        addCandidate(fieldConfig?.key);
        addCandidate(fieldConfig?.label);
        (fieldConfig?.aliases || []).forEach(addCandidate);

        return [...candidates].some(source => Object.prototype.hasOwnProperty.call(row, source));
    }

    /**
     * 只看首个非空单元格：它是"合计/总计/小计/本页合计/累计/共计"这类标签（可带冒号和说明）时判为页脚。
     * 不看其他列，避免把摘要写着"合计"的真实交易当成页脚。
     */
    static isSummaryFooterRow(row: Record<string, any>): boolean {
        if (!row || typeof row !== 'object') return false;
        const firstValue = Object.entries(row)
            .filter(([key]) => !key.startsWith('_'))
            .map(([, value]) => String(value ?? '').trim())
            .find(Boolean);
        if (!firstValue) return false;
        return /^(本页|本月|本期|全部)?(合计|总计|小计|累计|共计)(\s*[:：].*|\s*\d+\s*笔.*)?$/.test(firstValue.replace(/\s+/g, ' '));
    }

    /**
     * 将原始行映射到数据库模式对象
     */
    static mapRow(
        row: any,
        mapping: Record<string, string | string[]>,
        customValues: Record<string, any>,
        typeConfig: any,
        skippedLog: any[] | null | undefined,
        columnSplits: DataImportColumnSplit[] = [],
        debitCreditMappings: DataImportDebitCreditMappings = {},
        validationOptions: DataMappingValidationOptions = {},
    ): any | null {
        row = applyColumnSplitsToRow(row, columnSplits);
        // 页脚汇总行（"合计""本页小计：12笔"等）不是数据，直接跳过，不进人工修正
        if (this.isSummaryFooterRow(row)) return null;
        const mappedRow: any = {};
        const extraData: any = {};
        const config = typeConfig;

        // 0. 处理空映射（恒等映射）
        let activeMapping = { ...(mapping || {}) };
        columnSplits.forEach(rule => {
            activeMapping[rule.firstTargetField] = rule.firstTargetField;
            activeMapping[rule.secondTargetField] = rule.secondTargetField;
        });
        if (!activeMapping || Object.keys(activeMapping).length === 0) {
            activeMapping = {};
            // 如果可用，首选配置字段以确保正确的系统键
            if (config && config.fields) {
                config.fields.forEach((f: any) => activeMapping[f.key] = f.key);
            } else {
                Object.keys(row).forEach(k => activeMapping[k] = k);
            }
        }

        let hasValidData = false;
        const rawValues: any = {};
        // 证据链用的源单元格原文（审查报告 M-9）：提取策略会直接产出标准化结果，rawValues 里拿不到原文
        const sourceCellText = (sysKey: string): unknown => {
            const column = activeMapping[sysKey];
            const columns = Array.isArray(column) ? column : column ? [column] : [];
            return columns
                .map(name => row[name])
                .find(value => value !== undefined && value !== null && String(value).trim() !== '');
        };

        // 1. 迭代系统字段（目标）
        // 确保包括所有配置的字段，即使未映射（以便触发提取策略）
        const targetKeys = new Set(Object.keys(activeMapping));
        if (config && config.fields) {
            config.fields.forEach((f: any) => targetKeys.add(f.key));
        }

        for (const sysKey of targetKeys) {
            const excelCol = activeMapping[sysKey];
            let rawValue: any = undefined;

            // 查找字段配置
            const fieldConfig = config?.fields?.find((f: any) => f.key === sysKey);

            // 1.1 提取值 (Strategy or Default)
            let handledByStrategy = false;
            if (sysKey === 'debit_credit_flag' && excelCol) {
                const sourceColumns = Array.isArray(excelCol) ? excelCol : [excelCol];
                const sourceValue = sourceColumns
                    .map(column => row[column])
                    .find(value => value !== undefined && value !== null && String(value).trim() !== '');
                const manualDirection = resolveDebitCreditMapping(sourceValue, debitCreditMappings);
                if (manualDirection) {
                    rawValue = toStandardDebitCreditFlag(manualDirection);
                    handledByStrategy = true;
                }
            }
            for (const strategy of this.strategies) {
                // Only allow extraction strategies to handle value extraction
                if (!handledByStrategy && strategy.strategyType === 'extraction' && strategy.canHandle(sysKey, fieldConfig, row, activeMapping)) {
                    rawValue = strategy.clean(null, sysKey, fieldConfig, row, activeMapping);
                    handledByStrategy = true;
                    break;
                }
            }

            if (!handledByStrategy) {
                // Default Extraction Logic
                if (Array.isArray(excelCol)) {
                    if (sysKey === 'summary') {
                        rawValue = excelCol
                            .map(col => row[col])
                            .filter(value => value !== undefined && value !== null && String(value).trim() !== '')
                            .map(value => String(value).trim())
                            .join(' ');
                    } else {
                        // Priority list - take first non-empty
                        for (const col of excelCol) {
                            if (row[col] !== undefined && row[col] !== null && String(row[col]).trim() !== '') {
                                rawValue = row[col];
                                break;
                            }
                        }
                    }
                } else {
                    rawValue = row[excelCol];
                }
            }

            // 存储原始值用于错误报告
            rawValues[sysKey] = rawValue;

            // 1.2 如果缺失则注入自定义值
            if ((rawValue === undefined || rawValue === null || String(rawValue).trim() === '') && customValues && customValues[sysKey] !== undefined) {
                rawValue = customValues[sysKey];
                rawValues[sysKey] = rawValue;
            }

            // 1.3 如果仍然为空则跳过
            if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
                continue;
            }

            // 1.4 格式化/清洗
            let cleanedValue: any = String(rawValue).trim();
            // 如果原始值是数字，则允许数字清洗器输入（用于日期清洗器）
            const isNumericClean = typeof rawValue === 'number' && config?.fields?.find((f: any) => f.key === sysKey && ['datetime', 'date', 'time'].includes(f.type));

            // 确定清洗器类型：显式清洗器 > 显式类型 > 从键推断
            const cleanerType = fieldConfig?.cleaner || fieldConfig?.type || inferCleanerType(sysKey);

            if (cleanerType) {
                const cleaner = getCleanerForType(cleanerType);
                if (cleaner) {
                    const cleanerResult = cleaner.clean(isNumericClean ? rawValue : cleanedValue);
                    if (cleanerResult !== null && cleanerResult !== undefined) {
                        cleanedValue = cleanerResult;
                    } else if (fieldConfig?.required) {
                        // 必填字段清洗失败保持 null：让必填校验把该行送入人工修正，而不是带脏数据入库
                        cleanedValue = cleanerResult;
                    }
                    // 可选字段清洗失败时保留 trim 后的原文：取证数据不静默清空，
                    // 数值消费方均有 CAST/COALESCE 兜底，文本消费方按原文展示
                }
            }

            // Apply Post-Extraction Strategies (Cleaning)
            for (const strategy of this.strategies) {
                // Strategies that didn't handle extraction might handle cleaning
                // But DateMerge handled extraction. 
                // We need to be careful not to double apply or apply incorrectly.
                // DateMergeStrategy.canHandle checks for array mapping.
                // CallTypeStrategy checks for key 'call_type'.

                // If we already handled by strategy (DateMerge), cleanedValue is basically rawValue (which is the merged value).
                // But DateMerge returned a value, which we assigned to rawValue.
                // Then we did standard cleaning (getCleanerForType).
                // Now we do post-cleaning strategies.

                // Refinement: Strategies should probably be split into Extraction vs Cleaning?
                // Or just keep simple:
                if (!handledByStrategy && strategy.canHandle(sysKey, fieldConfig, row, activeMapping)) {
                    cleanedValue = strategy.clean(cleanedValue, sysKey, fieldConfig, row, activeMapping);
                }
            }

            mappedRow[sysKey] = cleanedValue;
            hasValidData = true;
        }

        // 2. 捕获额外数据（未映射字段）
        if (config && config.allow_extra_data) {
            const mappedKeys = new Set(Object.values(activeMapping).flat());
            Object.keys(row).forEach(k => {
                if (!mappedKeys.has(k)) {
                    extraData[k] = row[k];
                }
            });
            if (Object.keys(extraData).length > 0) {
                mappedRow.extra_data = JSON.stringify(extraData);
            }
        }

        this.deriveTransactionTimeFromTimestamp(mappedRow, rawValues, config);

        // 3. 验证（必填字段）
        if (config && config.fields) {
            const missingRequired: string[] = [];
            const missingRequiredKeys: string[] = [];
            for (const field of config.fields) {
                const val = mappedRow[field.key];
                if (field.required && (val === undefined || val === null || val === '')) {
                    const isAbsentBankSource = config.table === 'bank_transactions'
                        && !this.hasSourceColumn(row, activeMapping[field.key], field);
                    const allowAbsentBankSource = isAbsentBankSource
                        && (
                            validationOptions.allowAbsentRequiredBankSourceFields
                            || (field.key !== 'account' && field.key !== 'card_number')
                        );
                    if (allowAbsentBankSource) {
                        mappedRow[field.key] = '';
                        continue;
                    }
                    missingRequired.push(field.label || field.key);
                    missingRequiredKeys.push(field.key);
                }
            }

            if (missingRequired.length > 0) {
                const reason = `Missing required field: ${missingRequired.join(', ')}`;
                logger.warn(`[DataMapper] Validation failed for DataType [${config.label || 'unknown'}]: ${reason}`, {
                    mappedKeys: Object.keys(mappedRow),
                    missingKeys: missingRequiredKeys
                });

                if (skippedLog) {
                    const errorRow = { ...mappedRow };
                    for (const field of config.fields) {
                        if (field.required && !errorRow[field.key]) {
                            errorRow[field.key] = rawValues[field.key];
                        }
                    }

                    skippedLog.push({
                        row: errorRow,
                        reason: reason,
                        errorFields: missingRequired,
                        errorKeys: missingRequiredKeys
                    });
                }
                return null;
            }

            const validKeys = new Set(config.fields.map((f: any) => f.key));
            validKeys.add('extra_data');
            validKeys.add('row_hash');

            Object.keys(mappedRow).forEach(key => {
                if (!validKeys.has(key)) {
                    delete mappedRow[key];
                }
            });
        }

        if (!hasValidData) {
            // logger.warn(`[DataMapper] Row skipped: No valid data mapped from raw row`, { rowKeys: Object.keys(row) });
            return null;
        }

        // 证据链：保留借贷标志和金额清洗前的原文（审查报告 M-9），由 BatchIngestor 在算完 row_hash 后写入
        recordRawValues(mappedRow, { debitCreditFlag: sourceCellText('debit_credit_flag'), amount: sourceCellText('amount') });
        return mappedRow;
    }
}
