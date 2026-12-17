import { getContainer, getTypes } from '../../di/lazyContainer';

/**
 * @file LegacyExcelParser.ts
 * @description 旧版 Excel 解析器 (XLS)，使用 SheetJS 处理旧格式文件
 * @author xq
 * @date 2025-01-16 12:55:00
 */
import { Knex } from 'knex';
import * as XLSX from 'xlsx';
import { BaseParser } from './BaseParser';
import { useFullNumberText } from './sheetCellText';
import { ImportOptions, ImportResult } from '../ImportTypes';
import { BatchIngestor } from '../processors/BatchIngestor';
import { DataMapper } from '../processors/DataMapper';
import { DataConfigService } from '../DataConfigService';
import { SheetOrientationDetector } from './SheetOrientationDetector';
import * as logger from '../../utils/logger';
import {
    countBankContextValues,
    extractBankContextValuesFromRowValues,
    mergeBankContextValues,
    type BankStatementContextValues,
} from './bankStatementContext';
import { normalizeWithBestBankStatementAdapter } from './bank-statement-adapters/registry';

function normalizeCell(value: unknown): string {
    return String(value ?? '').trim().replace(/[:：]$/, '');
}

function countNonEmptyCells(values: any[]): number {
    return values.filter(value => normalizeCell(value).length > 0).length;
}

function getConfidentRowContext(row: any[]): BankStatementContextValues | null {
    if (countNonEmptyCells(row) > 8) return null;
    const context = extractBankContextValuesFromRowValues(row);
    return countBankContextValues(context) >= 2 ? context : null;
}

function buildBaseContextValues(rows: any[][], headerRowIndex: number): BankStatementContextValues {
    if (headerRowIndex <= 0) return {};
    return mergeBankContextValues(
        rows
            .slice(0, headerRowIndex)
            .map(row => extractBankContextValuesFromRowValues(row)),
    );
}

function isRepeatedHeaderRow(row: any[], headers: Record<string, string>): boolean {
    const headerEntries = Object.entries(headers);
    if (headerEntries.length === 0) return false;

    let matches = 0;
    headerEntries.forEach(([colIdx, header]) => {
        const cellValue = normalizeCell(row[Number(colIdx)]);
        if (cellValue && cellValue === normalizeCell(header)) {
            matches++;
        }
    });

    return matches >= Math.max(2, Math.ceil(headerEntries.length * 0.6));
}

function buildBankStatementSnapshotRows(rows: any[][]): Array<{ number: number; values: any[] }> {
    return rows.map((values, index) => ({
        number: index + 1,
        values,
    }));
}

export class LegacyExcelParser extends BaseParser {
    async parse(trx: Knex.Transaction, tableName: string, options: ImportOptions): Promise<ImportResult> {
        logger.info('[LegacyExcelParser] parsing file with SheetJS...');

        // 防 OOM 保护：SheetJS 会将整个文件读入内存，容易导致 V8 OOM
        // 限制回退解析器的文件大小（例如：30MB）
        const stats = require('fs').statSync(options.sourceFile!);
        const fileSizeInMB = stats.size / (1024 * 1024);
        if (fileSizeInMB > 30) {
            throw new Error(`文件过大 (${fileSizeInMB.toFixed(2)}MB)，超过了万能回退解析器的内存安全限制(30MB)。请将文件拆分后重试，或确保文件是标准 XLSX 格式以便启用流式解析。`);
        }

        const workbook = XLSX.readFile(options.sourceFile!, { cellNF: true });

        let batch: any[] = [];
        let totalImported = 0;
        let totalDuplicates = 0;
        let totalRows = 0;
        let sheetMatched = false;

        const config = (await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig());
        const typeConfig = config[options.dataType];
        const aliases = new Map<string, string>();
        if (typeConfig && typeConfig.fields) {
            typeConfig.fields.forEach((f: any) => {
                if (f.aliases) f.aliases.forEach((a: any) => aliases.set(a, f.label));
                aliases.set(f.label, f.label);
                aliases.set(f.key, f.label); // Key maps to Label
            });
        }

        for (const sheetName of workbook.SheetNames) {
            if (options.sheetName && sheetName !== options.sheetName) continue;
            sheetMatched = true;

            const worksheet = workbook.Sheets[sheetName];
            // 数字单元格改用完整数值作为文本，避免卡号变成 "6.22202E+15"、金额 1234.56 变成 "1,235"
            useFullNumberText(worksheet);
            // 使用 header: 1 获取数组的数组，便于检查表头
            // raw: false 读取文本，日期、补零格式保留单元格的显示文本
            const rows: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false, defval: '' });

            if (rows.length === 0) continue;

            // 1. 检测方向（针对旧版文件的简单启发式算法）
            // 如果第 0 行与配置标签匹配 -> 水平
            // 如果第 0 列与配置标签匹配 -> 垂直

            let possibleHeaders = rows[0].map(c => String(c).trim());
            let horizontalMatches = possibleHeaders.filter(h => aliases.has(h)).length;

            let verticalMatches = 0;
            // Scan first 10 rows col 0
            for (let i = 0; i < Math.min(rows.length, 10); i++) {
                if (rows[i][0] && aliases.has(String(rows[i][0]).trim().replace(/[:：]$/, ''))) {
                    verticalMatches++;
                }
            }

            if (verticalMatches > horizontalMatches && verticalMatches >= 3) {
                // 垂直 / 表单模式
                const rowObj: any = {};
                const formMapping: Record<string, string> = {}; // SysKey -> Label (Identity usually for DataMapper if pre-mapped)

                // Scan all rows
                rows.forEach(row => {
                    const keyCell = row[0];
                    const valCell = row[1];
                    if (keyCell) {
                        const cleanKey = String(keyCell).trim().replace(/[:：]$/, '');
                        // Find system key for this label
                        let sysKey = cleanKey;
                        let label = cleanKey;

                        // Reverse lookup from aliases/config
                        // We need SysKey -> Label mapping for DataMapper?
                        // Actually DataMapper maps SysKey -> ExcelHeader (ColName).
                        /// Here we have Value. 
                        // We can construct an object { "SysKey": Value } and pass Identity Mapping.

                        // Find config field matching this label
                        const field = typeConfig?.fields?.find((f: any) =>
                            f.label === cleanKey || f.key === cleanKey || (f.aliases && f.aliases.includes(cleanKey))
                        );

                        if (field) {
                            rowObj[field.key] = valCell;
                        }
                    }
                });

                // Map and Add
                const identityMapping: Record<string, string> = {};
                Object.keys(rowObj).forEach(k => identityMapping[k] = k);

                const mapped = DataMapper.mapRow(
                    rowObj,
                    identityMapping,
                    options.customValues || {},
                    typeConfig,
                    options.skippedRows,
                    options.columnSplits,
                    options.debitCreditMappings,
                );
                if (mapped) {
                    batch.push(mapped);
                    totalRows++;
                }

            } else {
                // 水平模式（智能表头检测）
                let bestHeaderRowIndex = -1;
                let maxHeaderMatches = 0;
                let headers: Record<string, string> = {};
                const adapted = normalizeWithBestBankStatementAdapter({
                    filePath: options.sourceFile,
                    sheetName,
                    rows: buildBankStatementSnapshotRows(rows),
                });

                if (adapted) {
                    logger.info(`[LegacyExcelParser] Using bank statement adapter: ${adapted.adapterName}`);
                    bestHeaderRowIndex = adapted.headerRowIndex;
                    maxHeaderMatches = adapted.headers.length;
                    headers = adapted.tableHeaders;
                } else {
                    // Scan first 20 rows
                    const scanLimit = Math.min(rows.length, 20);
                    for (let i = 0; i < scanLimit; i++) {
                        const row = rows[i];
                        let matches = 0;
                        row.forEach((val: any) => {
                            if (!val) return;
                            const str = String(val).trim().replace(/[:：]$/, '');
                            if (aliases.has(str) || (typeConfig && typeConfig.fields && typeConfig.fields.some((f: any) => f.label === str))) matches++;
                        });

                        if (matches > maxHeaderMatches) {
                            maxHeaderMatches = matches;
                            bestHeaderRowIndex = i;
                        }
                    }
                }

                if (bestHeaderRowIndex === -1) {
                    bestHeaderRowIndex = 0; // Fallback
                    logger.warn(`[LegacyExcelParser] No header row detected. Defaulting to Row 0.`);
                } else {
                    logger.info(`[LegacyExcelParser] Detected Header at Row ${bestHeaderRowIndex} with ${maxHeaderMatches} matches.`);
                }

                // Build Table Mapping（优先使用前端传入的 options.mapping，与 ExcelStreamParser 保持一致）
                const headerRow = rows[bestHeaderRowIndex];

                if (!adapted) {
                    headerRow.forEach((h: any, colIdx: number) => {
                        const clean = String(h).trim();
                        if (clean) headers[colIdx] = clean;
                    });
                }

                const tableMapping = SheetOrientationDetector.buildFieldMapping(
                    headers,
                    typeConfig,
                    options.mapping,
                );
                const adaptedDataRowNumbers = adapted
                    ? new Set(adapted.dataRows.map(row => row.number))
                    : null;

                const mappedHeaderNames = new Set(Object.values(tableMapping).flat());

                // Iterate Data Rows
                const baseContextValues = buildBaseContextValues(rows, bestHeaderRowIndex);
                let activeContextValues = baseContextValues;
                for (let i = bestHeaderRowIndex + 1; i < rows.length; i++) {
                    const row = rows[i];
                    const rowContext = getConfidentRowContext(row);
                    if (rowContext) {
                        activeContextValues = mergeBankContextValues([rowContext, baseContextValues]);
                        continue;
                    }

                    if (isRepeatedHeaderRow(row, headers)) {
                        continue;
                    }

                    if (adaptedDataRowNumbers && !adaptedDataRowNumbers.has(i + 1)) {
                        continue;
                    }

                    const rowObj: any = {};
                    let isEmpty = true;

                    // Map by index using headers map
                    Object.keys(headers).forEach((colIdx: any) => {
                        const headerName = headers[colIdx];
                        const val = row[colIdx];
                        if (val !== undefined && val !== null && val !== '') {
                            isEmpty = false;
                            // We need to construct object like { "HeaderName": Value } for DataMapper
                            rowObj[headerName] = val;
                        } else if (mappedHeaderNames.has(headerName)) {
                            // 保留已映射列的空单元格键，确保必填字段校验能识别“列存在但值为空”
                            rowObj[headerName] = '';
                        }
                    });

                    if (!isEmpty) {
                        const mapped = DataMapper.mapRow(
                            rowObj,
                            tableMapping,
                            { ...activeContextValues, ...(options.customValues || {}) },
                            typeConfig,
                            options.skippedRows,
                            options.columnSplits,
                            options.debitCreditMappings,
                        );
                        if (mapped) {
                            // 与 ExcelStreamParser 用同一格式（工作表:Excel 行号）
                            BatchIngestor.setSourceRowMarker(mapped, sheetName, i + 1);
                            batch.push(mapped);
                            totalRows++;
                        }
                    }
                }
            }

            // Flush Batch per sheet (or verify BatchIngestor handles duplicates correctly across sheets)
            if (batch.length >= 500) {
                const { inserted, duplicates } = await BatchIngestor.insertBatch(trx, tableName, batch, options.dataType, typeConfig, { forceRowImport: options.forceRowImport, overwrite: options.overwrite });
                totalImported += inserted;
                totalDuplicates += duplicates;
                batch = [];
                if (options.onProgress) options.onProgress({ imported: totalImported, duplicates: totalDuplicates, processed: totalRows, total: 0, phase: 'importing' });
            }
        }

        if (batch.length > 0) {
            const { inserted, duplicates } = await BatchIngestor.insertBatch(trx, tableName, batch, options.dataType, typeConfig, { forceRowImport: options.forceRowImport, overwrite: options.overwrite });
            totalImported += inserted;
            totalDuplicates += duplicates;
            if (options.onProgress) options.onProgress({ imported: totalImported, duplicates: totalDuplicates, processed: totalRows, total: 0, phase: 'completing' });
        }

        if (options.sheetName && !sheetMatched) {
            return { success: false, message: `Sheet "${options.sheetName}" not found.` };
        }

        const skippedCount = options.skippedRows ? options.skippedRows.length : 0;
        return {
            success: true,
            importedCount: totalImported,
            duplicateCount: totalDuplicates,
            totalCount: totalRows + skippedCount,
            skippedCount: skippedCount,
            validationErrors: options.skippedRows
        };
    }
}
