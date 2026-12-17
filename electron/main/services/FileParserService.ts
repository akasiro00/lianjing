/**
 * @file FileParserService.ts
 * @description 文件解析服务，用于检查文件内容、获取表头和预览数据
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
// @ts-ignore
import ExcelJS from 'exceljs';
// @ts-ignore
import csv from 'csv-parser';
import * as logger from '../utils/logger';
// @ts-ignore
import FormTableParser from './FormTableParser';
import { InspectResult } from './ImportTypes';
import { ExcelParser } from './parsers/ExcelParser';
import { inferImportFileExtension } from './importFileFormat';
import {
    executeBestWorkbookBankStatementAdapter,
    hasWorkbookBankStatementAdapters,
    normalizeWithBestBankStatementAdapter,
} from './parsers/bank-statement-adapters/registry';
import { readBankStatementSampleSnapshots } from './parsers/bank-statement-adapters/sampleReader';
import {
    ExcelDecryptionService,
    PasswordRequiredError,
    PASSWORD_REQUIRED_CODE,
    type DecryptProgressEvent,
} from './ExcelDecryptionService';
import type { PasswordCandidate } from './excel-decryption/decryptCore';

import { injectable } from 'inversify';

@injectable()
export class FileParserService {

    private static applyWorkbookAdapterInspection(
        filePath: string,
        fileName: string,
        results: InspectResult[],
    ): InspectResult[] {
        if (!hasWorkbookBankStatementAdapters()) return results;

        try {
            const execution = executeBestWorkbookBankStatementAdapter(
                // 检查的是真实导入文件而非样本，使用 import 档位，与正式导入的上限保持一致
                readBankStatementSampleSnapshots(filePath, { profile: 'import' }),
            );
            if (!execution || execution.records.length === 0) return results;

            const recordsBySheet = new Map<string, typeof execution.records>();
            execution.records.forEach(record => {
                const sheetName = record.sheetName || 'default';
                const records = recordsBySheet.get(sheetName) || [];
                records.push(record);
                recordsBySheet.set(sheetName, records);
            });

            const transactionSheetNames = [...recordsBySheet.keys()];
            if (transactionSheetNames.length > 1) {
                const primarySheetName = transactionSheetNames[0];
                const mergedRecords = execution.records;
                const primaryResult = results.find(result => result.sheetName === primarySheetName);
                const adaptedResult: InspectResult = {
                    filePath,
                    fileName,
                    sheetName: primarySheetName,
                    headers: execution.headers,
                    signature: crypto.createHash('md5').update(execution.headers.join('|')).digest('hex'),
                    rowCount: mergedRecords.length,
                    preview: mergedRecords.slice(0, 50).map(record => record.values),
                    contextRows: execution.contextRows,
                    adapterId: execution.adapterId,
                    adapterName: execution.adapterName,
                    adapterWarnings: [
                        ...execution.warnings,
                        ...execution.errors,
                        `已合并 ${transactionSheetNames.length} 个交易 Sheet`,
                    ],
                    recommendedTemplateId: execution.recommendedTemplateId,
                };
                if (primaryResult) Object.assign(primaryResult, adaptedResult);
                else results.push(adaptedResult);
                return results.filter(result => (
                    result.sheetName === primarySheetName
                    || !transactionSheetNames.includes(result.sheetName || '')
                ));
            }

            recordsBySheet.forEach((records, sheetName) => {
                const inspectResult = results.find(result => result.sheetName === sheetName);
                const adaptedResult: InspectResult = {
                    filePath,
                    fileName,
                    sheetName,
                    headers: execution.headers,
                    signature: crypto.createHash('md5').update(execution.headers.join('|')).digest('hex'),
                    rowCount: records.length,
                    preview: records.slice(0, 50).map(record => record.values),
                    contextRows: execution.contextRows,
                    adapterId: execution.adapterId,
                    adapterName: execution.adapterName,
                    adapterWarnings: [...execution.warnings, ...execution.errors],
                    recommendedTemplateId: execution.recommendedTemplateId,
                };
                if (inspectResult) Object.assign(inspectResult, adaptedResult);
                else results.push(adaptedResult);
            });
        } catch (error) {
            logger.warn('[FileParser] Workbook adapter inspection skipped', error);
        }
        return results;
    }

    /**
     * 检查文件以获取表头和预览数据。
     * 尽可能使用流式传输以避免内存问题；如遇加密 Excel 则透明解密到临时文件后再解析。
     */
    static async inspect(
        filePath: string,
        inspectOptions?: {
            manualPassword?: string;
            batchPreferredPasswords?: PasswordCandidate[];
            skipStoredPasswords?: boolean;
            onDecryptProgress?: (event: DecryptProgressEvent) => void;
            onPasswordMatched?: (candidate: PasswordCandidate) => void;
        },
    ): Promise<InspectResult[]> {
        const fileName = path.basename(filePath);
        let fileSize = 0;
        try {
            const stats = fs.statSync(filePath);
            fileSize = stats.size;
        } catch (e) {
            logger.warn(`[FileParser] Could not get file size for ${filePath}`);
        }

        try {
            return await ExcelDecryptionService.withReadableFile(
                filePath,
                {
                    manualPassword: inspectOptions?.manualPassword,
                    batchPreferredPasswords: inspectOptions?.batchPreferredPasswords,
                    skipStoredPasswords: inspectOptions?.skipStoredPasswords,
                    onProgress: inspectOptions?.onDecryptProgress,
                },
                async (ctx) => {
                    if (ctx.decrypted && ctx.matchedPassword) {
                        inspectOptions?.onPasswordMatched?.({
                            password: ctx.matchedPassword,
                            id: ctx.matchedPasswordId,
                            name: ctx.matchedPasswordName,
                            source: 'batch',
                        });
                    }

                    const readablePath = ctx.readablePath;
                    const ext = inferImportFileExtension(readablePath);

                    const finalizeResults = (items: InspectResult[]): InspectResult[] => {
                        items.forEach((r) => {
                            // 始终对外返回原始文件路径与文件名，防止临时路径污染后续导入流程
                            r.filePath = filePath;
                            r.fileName = fileName;
                            r.fileSize = fileSize;
                            if (ctx.decrypted) {
                                r.decrypted = true;
                                r.matchedPasswordName = ctx.matchedPasswordName;
                            }
                        });
                        return items;
                    };

                    try {
                        let results: InspectResult[] = [];
                        if (ext === '.xlsx') {
                            results = await ExcelParser.inspect(readablePath);
                        } else if (ext === '.csv' || ext === '.txt') {
                            results = await this.inspectCsv(readablePath, fileName);
                        } else if (ext === '.json') {
                            results = await this.inspectJson(readablePath, fileName);
                        } else if (ext === '.xls') {
                            const XLSX = require('xlsx');
                            results = await this.inspectXlsLegacy(readablePath, fileName, XLSX);
                        } else {
                            const rawExt = path.extname(filePath).toLowerCase();
                            throw new Error(`Unsupported file extension: ${rawExt || '无扩展名'}`);
                        }

                        if (ext === '.xlsx' || ext === '.xls') {
                            results = this.applyWorkbookAdapterInspection(readablePath, fileName, results);
                        }

                        return finalizeResults(results);
                    } catch (error: any) {
                        // 如果 ExcelJS 失败 (例如严格流式传输问题)，则回退到 XLSX
                        if (ext === '.xlsx') {
                            try {
                                logger.warn(`[FileParser] ExcelJS failed for ${fileName}, falling back to SheetJS (Legacy). Error: ${error.message}`);
                                const XLSX = require('xlsx');
                                const legacyResults = await this.inspectXlsLegacy(readablePath, fileName, XLSX);
                                const fallbackResults = this.applyWorkbookAdapterInspection(
                                    readablePath,
                                    fileName,
                                    legacyResults,
                                );
                                return finalizeResults(fallbackResults);
                            } catch (fallbackError: any) {
                                logger.error(`[FileParser] Fallback Inspect failed for ${filePath}`, fallbackError);
                                return [{ filePath, fileName, error: fallbackError.message, fileSize }];
                            }
                        }

                        logger.error(`[FileParser] Inspect failed for ${filePath}`, error);
                        return [{ filePath, fileName, error: error.message, fileSize }];
                    }
                },
            );
        } catch (error: any) {
            if (error instanceof PasswordRequiredError || error?.code === PASSWORD_REQUIRED_CODE) {
                logger.info(`[FileParser] Password required for ${fileName}`, {
                    triedCount: error.triedCount ?? 0,
                });
                return [{
                    filePath,
                    fileName,
                    error: error.message,
                    errorCode: PASSWORD_REQUIRED_CODE,
                    triedPasswordCount: error.triedCount ?? 0,
                    fileSize,
                }];
            }

            logger.error(`[FileParser] Inspect failed for ${filePath}`, error);
            return [{ filePath, fileName, error: error.message, fileSize }];
        }
    }

    /**
     * 解析完整文件内容 (用于旧版 parse-file IPC 或单表视图)
     */
    static async parseFull(filePath: string, options: any = {}): Promise<any> {
        const ext = inferImportFileExtension(filePath);
        const targetSheetName = options.sheetName;
        const maxLimit = options.limit || 10000; // IPC 内存保护限制

        try {
            if (ext === '.xlsx') {
                const stream = fs.createReadStream(filePath);
                const workbookReader = new ExcelJS.stream.xlsx.WorkbookReader(stream, {
                    entries: 'emit',
                    sharedStrings: 'cache',
                    worksheets: 'emit'
                });

                const results: any[] = [];
                let headers: string[] = [];
                let totalCount = 0;

                for await (const worksheetReader of workbookReader) {
                    const sheetName = (worksheetReader as any).name;
                    if (targetSheetName && sheetName !== targetSheetName) {
                        for await (const row of worksheetReader) { /* 消耗并忽略 */ }
                        continue;
                    }

                    let rowCount = 0;
                    for await (const row of worksheetReader) {
                        if (rowCount === 0) {
                            const cleanValues = (row.values as any[]).slice(1);
                            headers = cleanValues.map(v => String(v || '').trim());
                            rowCount++;
                            continue;
                        }

                        totalCount++;

                        // 只保留最多 maxLimit 条数据存回前端，防止 IPC 奔溃
                        if (results.length < maxLimit) {
                            const cleanValues = (row.values as any[]).slice(1);
                            const obj: any = {};
                            headers.forEach((h, i) => {
                                if (h) obj[h] = cleanValues[i];
                            });
                            results.push(obj);
                        }

                        rowCount++;
                    }
                    if (targetSheetName) break;
                    if (totalCount > 0) break;
                }

                return {
                    success: true,
                    fullData: results,
                    previewData: results.slice(0, 50),
                    availableFields: headers,
                    totalRecords: totalCount,
                    isTruncated: totalCount > maxLimit
                };

            } else if (ext === '.csv' || ext === '.txt') {
                return new Promise((resolve) => {
                    const results: any[] = [];
                    let headers: string[] = [];
                    let totalCount = 0;

                    fs.createReadStream(filePath)
                        .pipe(csv())
                        .on('headers', (h: any) => headers = h)
                        .on('data', (data: any) => {
                            totalCount++;
                            if (results.length < maxLimit) {
                                results.push(data);
                            }
                        })
                        .on('end', () => {
                            resolve({
                                success: true,
                                fullData: results,
                                previewData: results.slice(0, 50),
                                availableFields: headers,
                                totalRecords: totalCount,
                                isTruncated: totalCount > maxLimit
                            });
                        })
                        .on('error', (err: any) => {
                            resolve({ success: false, message: err.message });
                        });
                });
            } else {
                return { success: false, message: `Unsupported format: ${ext}` };
            }
        } catch (error: any) {
            return { success: false, message: error.message };
        }
    }

    private static async inspectCsv(filePath: string, fileName: string): Promise<InspectResult[]> {
        return new Promise((resolve) => {
            const preview: any[] = [];
            let headers: string[] = [];
            let rowCount = 0;
            const MAX_PREVIEW = 50;

            fs.createReadStream(filePath)
                .pipe(csv())
                .on('headers', (h: any) => headers = h)
                .on('data', (data: any) => {
                    if (rowCount < MAX_PREVIEW) {
                        preview.push(data);
                    }
                    rowCount++;
                })
                .on('end', () => {
                    const signature = crypto.createHash('md5').update(headers.join('|')).digest('hex');
                    resolve([{
                        filePath,
                        fileName,
                        sheetName: 'CSV',
                        headers,
                        signature,
                        rowCount,
                        preview
                    }]);
                })
                .on('error', (err: any) => {
                    resolve([{ filePath, fileName, error: err.message }]);
                });
        });
    }

    private static async inspectJson(filePath: string, fileName: string): Promise<InspectResult[]> {
        const content = await fs.promises.readFile(filePath, 'utf8');
        const jsonData = JSON.parse(content);
        if (Array.isArray(jsonData) && jsonData.length > 0) {
            const headers = Object.keys(jsonData[0]);
            const signature = crypto.createHash('md5').update(headers.join('|')).digest('hex');
            return [{
                filePath,
                fileName,
                sheetName: 'JSON',
                headers,
                signature,
                rowCount: jsonData.length,
                preview: jsonData.slice(0, 50)
            }];
        }
        return [];
    }

    private static async inspectXlsLegacy(filePath: string, fileName: string, XLSX: any): Promise<InspectResult[]> {
        const workbook = XLSX.readFile(filePath);
        const results: InspectResult[] = [];

        workbook.SheetNames.forEach((sheetName: string) => {
            const worksheet = workbook.Sheets[sheetName];
            const matrix = XLSX.utils.sheet_to_json(worksheet, {
                header: 1,
                raw: false,
                defval: '',
            }) as any[][];
            const adapted = normalizeWithBestBankStatementAdapter({
                filePath,
                fileName,
                sheetName,
                rows: matrix.map((values, index) => ({ number: index + 1, values })),
            });

            if (adapted) {
                const preview = adapted.dataRows.map(row => {
                    const previewRow: Record<string, any> = {};
                    Object.entries(adapted.tableHeaders).forEach(([colIdx, header]) => {
                        previewRow[header] = row.values[Number(colIdx)];
                    });
                    return previewRow;
                });

                results.push({
                    filePath,
                    fileName,
                    sheetName,
                    headers: adapted.headers.filter(header => header),
                    signature: crypto.createHash('md5').update(adapted.headers.join('|')).digest('hex'),
                    rowCount: adapted.dataRows.length,
                    preview,
                    contextRows: adapted.contextRows,
                    adapterId: adapted.adapterId,
                    adapterName: adapted.adapterName,
                    adapterWarnings: adapted.warnings,
                    recommendedTemplateId: adapted.recommendedTemplateId,
                });
                return;
            }

            const rawData: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: null });

            if (rawData && rawData.length > 0) {
                const headers = Object.keys(rawData[0]);
                const signature = crypto.createHash('md5').update(headers.join('|')).digest('hex');
                results.push({
                    filePath,
                    fileName,
                    sheetName,
                    headers,
                    signature,
                    rowCount: rawData.length,
                    preview: rawData.slice(0, 50)
                });
            }
        });
        return results;
    }

    static async exportData(filePath: string, data: any[], dataType: string): Promise<{ success: boolean, message?: string }> {
        try {
            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet(dataType || 'Sheet1');

            if (!data || data.length === 0) {
                await workbook.xlsx.writeFile(filePath);
                return { success: true };
            }

            const keys = Object.keys(data[0]);
            worksheet.addRow(keys);
            worksheet.getRow(1).font = { bold: true };

            data.forEach((item: any) => {
                const row: any[] = [];
                keys.forEach(key => row.push(item[key]));
                worksheet.addRow(row);
            });

            await workbook.xlsx.writeFile(filePath);
            return { success: true };
        } catch (error: any) {
            return { success: false, message: error.message };
        }
    }
}
