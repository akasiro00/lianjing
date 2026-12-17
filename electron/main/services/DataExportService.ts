/**
 * @file DataExportService.ts
 * @description 数据导出服务，负责将大数据集高效导出为 Excel 文件
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { Knex } from 'knex';
import ExcelJS from 'exceljs';
import DataSchema from './DataSchema';
import { getContainer, getTypes } from '../di/lazyContainer';

import { QueryOptions } from './DataQuery';
import { DataConfigService } from './DataConfigService';
import { app } from 'electron';
import * as fs from 'fs';
import * as logger from '../utils/logger';
import {
    NON_SEARCHABLE_SYSTEM_FIELDS,
    createAllowedFieldSet,
    isAllowedField,
    limitLikeFallbackFields,
    parseSearchTerms
} from './data-query/queryGuardrails';

/**
 * 高效导出大数据集的服务
 */
import { injectable } from 'inversify';
import { PROVENANCE_TABLE, formatSourceLocation, loadImportFileNames } from './processors/rowProvenance';
import { maskRow } from '../../common/sensitiveMask';

/**
 * 高效导出大数据集的服务
 */
@injectable()
export class DataExportService {

    /**
     * 使用流式传输将数据导出到 Excel 文件
     */
    static async exportData(caseKnex: Knex, options: QueryOptions & { filePath: string, reportId?: number, columns?: any[], masked?: boolean }): Promise<{ success: boolean, message?: string }> {
        const { dataType, filters = {}, globalSearch, orderBy, orderDir, filePath, reportId, columns: customColumns } = options;
        // 脱敏导出（审查报告 M-13）：证件号、卡号、手机号保留首尾，姓名保留姓
        const masked = options.masked === true;

        // 处理分析结果导出
        if (dataType === 'analysis_result') {
            if (!reportId) throw new Error('Exporting analysis results requires reportId');
            return this.exportAnalysisResult(caseKnex, reportId, filePath, customColumns);
        }

        const dataSchema = getContainer().get<DataSchema>(getTypes().DataSchema);
        const tableName = await dataSchema.getTableName(dataType);
        const schemaFields = await dataSchema.getSchemaFields(dataType);
        const allowedFields = createAllowedFieldSet(schemaFields);

        // 1. 准备工作簿和工作表
        const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
            filename: filePath,
            useStyles: true,
            useSharedStrings: true
        });

        // 1.5 获取配置
        const configService = getContainer().get<DataConfigService>(getTypes().DataConfigService);
        const fullConfig = await configService.getDataConfig();
        const config = fullConfig[dataType];
        const sheetName = config?.label || dataType;
        const worksheet = workbook.addWorksheet(sheetName);

        // 2. 设置列
        const columns: Partial<ExcelJS.Column>[] = [];
        if (customColumns && customColumns.length > 0) {
            // 使用前端传来的列定义（包含顺序和显隐）
            customColumns.forEach((c: any) => {
                columns.push({ header: c.label, key: c.key, width: 25 });
            });
        } else if (config && config.fields) {
            // 回退到默认配置
            config.fields.forEach((f: any) => {
                columns.push({ header: f.label, key: f.key, width: 20 });
            });
        }

        if (columns.length === 0 || !columns.find(c => c.key === 'created_at')) {
            columns.push({ header: '创建时间', key: 'created_at', width: 20 });
        }

        worksheet.columns = columns;

        // 3. 构建查询
        const query = caseKnex(tableName);

        // -- 应用过滤器 --
        Object.entries(filters).forEach(([key, value]) => {
            if (!isAllowedField(key, allowedFields)) {
                logger.warn(`[DataExportService] Ignored invalid filter field: ${key}`);
                return;
            }
            if (value) {
                if (Array.isArray(value)) {
                    query.whereIn(key, value);
                } else {
                    query.where(key, 'like', `%${value}%`);
                }
            }
        });

        // -- 应用全局搜索 -- 
        if (globalSearch && globalSearch.trim()) {
            const rawTerms = parseSearchTerms(globalSearch);
            const globalKeywords: string[] = [];
            const columnFilters: { key: string, value: string }[] = [];

            for (const term of rawTerms) {
                const separatorIndex = term.indexOf(':') > -1 ? term.indexOf(':') : term.indexOf('：');
                if (separatorIndex > 0) {
                    const fieldLabel = term.substring(0, separatorIndex);
                    const value = term.substring(separatorIndex + 1);
                    const field = schemaFields.find(f => f.key === fieldLabel || f.label === fieldLabel || (f.aliases && f.aliases.includes(fieldLabel)));
                    if (field && value && isAllowedField(field.key, allowedFields)) {
                        columnFilters.push({ key: field.key, value });
                        continue;
                    }
                }
                globalKeywords.push(term);
            }

            columnFilters.forEach(filter => {
                query.where(filter.key, 'like', `%${filter.value}%`);
            });

            if (globalKeywords.length > 0) {
                const searchableFields = limitLikeFallbackFields((schemaFields || [])
                    .filter(f => isAllowedField(f.key, allowedFields))
                    .filter(f => !NON_SEARCHABLE_SYSTEM_FIELDS.includes(f.key)))
                    .map(f => f.key);

                query.where(builder => {
                    globalKeywords.forEach(keyword => {
                        builder.where(group => {
                            group.whereRaw(`extra_data LIKE ?`, [`%${keyword}%`]);
                            searchableFields.forEach(field => {
                                group.orWhere(field, 'like', `%${keyword}%`);
                            });
                        });
                    });
                });
            }
        }

        // -- 应用排序 --
        if (orderBy && isAllowedField(orderBy, allowedFields)) {
            query.orderBy(orderBy, orderDir === 'desc' ? 'desc' : 'asc');
        } else {
            if (orderBy) {
                logger.warn(`[DataExportService] Ignored invalid order field: ${orderBy}`);
            }
            query.orderBy('id', 'desc');
        }

        // 4. 流式传输数据
        try {
            // 银行流水导出也带上可读的来源位置（审查报告 M-9）；先查好文件名，再开流
            const fileNames = tableName === PROVENANCE_TABLE ? await loadImportFileNames(caseKnex) : null;
            const stream = query.stream();

            for await (const row of stream) {
                if (fileNames) (row as any).source_location = formatSourceLocation(row as any, fileNames);
                worksheet.addRow(masked ? maskRow(row as Record<string, unknown>) : row).commit();
            }

            await workbook.commit();
            return { success: true };

        } catch (err: any) {
            throw new Error(`Export failed: ${err.message}`);
        }
    }

    private static async exportAnalysisResult(caseKnex: Knex, reportId: number, filePath: string, customColumns?: any[]): Promise<{ success: boolean }> {
        const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
            filename: filePath,
            useStyles: true,
            useSharedStrings: true
        });
        const worksheet = workbook.addWorksheet('分析结果');

        // 从前端设置列或自动检测
        if (customColumns && customColumns.length > 0) {
            worksheet.columns = customColumns.map(c => ({
                header: c.label,
                key: c.key,
                width: 20
            }));
        } else {
            worksheet.columns = [{ header: '内容', key: 'content', width: 100 }];
        }

        try {
            const stream = caseKnex('analysis_results')
                .where('report_id', reportId)
                .select('content')
                .stream();

            for await (const row of stream) {
                try {
                    const data = typeof row.content === 'string' ? JSON.parse(row.content) : row.content;
                    worksheet.addRow(data).commit();
                } catch (e) {
                    // 忽略解析错误
                }
            }

            await workbook.commit();
            return { success: true };
        } catch (err: any) {
            throw new Error(`Analysis export failed: ${err.message}`);
        }
    }

    /**
     * 将内存中的对象数组导出到 Excel
     */
    static async exportArrayToExcel(data: any[], columns: { key: string, label: string }[], filePath: string, masked = false): Promise<{ success: boolean; message?: string }> {
        const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
            filename: filePath,
            useStyles: true,
            useSharedStrings: true
        });

        try {
            const worksheet = workbook.addWorksheet('Export Data');

            // 设置列
            worksheet.columns = columns.map(c => ({
                header: c.label,
                key: c.key,
                width: 20
            }));

            // 添加行（脱敏导出时按字段脱敏，审查报告 M-13）
            data.forEach(row => {
                worksheet.addRow(masked && row && typeof row === 'object' ? maskRow(row) : row).commit();
            });

            await workbook.commit();
            return { success: true };
        }

        catch (err: any) {
            // 如果失败清理？
            // workbook.commit() 可能会失败
            throw new Error(`Array export failed: ${err.message}`);
        }
    }
}
