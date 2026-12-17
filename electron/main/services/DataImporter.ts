import { injectable } from 'inversify';
import type { Knex } from 'knex';
import fs from 'fs';
import * as logger from '../utils/logger';
import { getContainer, getTypes } from '../di/lazyContainer';
import DataSchema from './DataSchema';
import dataConfigService, { DataConfigService } from './DataConfigService';
import type { ImportOptions, ImportResult } from './ImportTypes';
import {
    createDuplicateImportResult,
    findSuccessfulImportLog,
    recordImportLog,
    removePreviousImportLogs,
} from './data-import/importLogRepository';
import { getImportFileExtension, parseImportFile } from './data-import/importParserSelector';
import { ExcelDecryptionService } from './ExcelDecryptionService';
import { BatchIngestor } from './processors/BatchIngestor';
import { DataMapper, type DataMappingValidationOptions } from './processors/DataMapper';
import { runWithImportContext } from './processors/rowProvenance';
import { describeCrossFileOverlap, reviewCrossFileOverlap } from './processors/crossFileOverlap';

class DryRunRollback extends Error {}

function getDataSchemaService(): any {
    try {
        return getContainer().get<DataSchema>(getTypes().DataSchema);
    } catch (error) {
        return typeof DataSchema === 'function' ? new DataSchema() : DataSchema;
    }
}

function getDataConfigService(): DataConfigService {
    try {
        return getContainer().get<DataConfigService>(getTypes().DataConfigService);
    } catch (error) {
        return dataConfigService as DataConfigService;
    }
}

@injectable()
export class DataImporter {
    static async importFromFile(caseKnex: Knex, options: ImportOptions): Promise<ImportResult> {
        const filePath = options.sourceFile;
        if (!filePath || !fs.existsSync(filePath)) {
            return { success: false, message: 'File not found' };
        }

        const oversizedImageFile = this.validatePersonalInfoFileSize(filePath, options.dataType);
        if (oversizedImageFile) {
            return oversizedImageFile;
        }

        const dataSchema = getDataSchemaService();
        const tableName = await dataSchema.getTableName(options.dataType);

        return caseKnex.transaction(async (trx) => {
            await this.prepareTargetTable(dataSchema, trx, tableName, options.dataType);

            options.onProgress?.({
                phase: 'hashing',
                message: 'Checking file integrity...',
                processed: 0,
                total: 0,
            });

            const fileHash = await BatchIngestor.calculateFileHash(filePath);
            const duplicateResult = await this.checkDuplicateImport(trx, options, fileHash);
            if (duplicateResult) {
                return duplicateResult;
            }

            const ext = getImportFileExtension(filePath);
            logger.info(`[DataImporter] Importing ${filePath} as ${options.dataType} (Format: ${ext})`);
            options.onProgress?.({
                phase: 'initializing',
                message: 'Starting parser...',
                processed: 0,
                total: 0,
            });

            try {
                // 仅在解析阶段将加密文件透明解密至临时路径，fileHash 与 import_logs 仍严格绑定原始 options.sourceFile
                const result = await ExcelDecryptionService.withReadableFile(
                    filePath,
                    {},
                    async (ctx) => {
                        const parserOptions: ImportOptions = {
                            ...options,
                            sourceFile: ctx.readablePath,
                            skippedRows: options.skippedRows ?? [],
                        };
                        // 批次标识（文件哈希）随调用链传给 BatchIngestor，写进每条流水的 source_file_hash（审查报告 M-9）
                        return runWithImportContext({ fileHash }, () => parseImportFile(trx, tableName, parserOptions));
                    },
                );
                // 跨文件重叠第 2、3 档（审查报告 M-1）：只提示，不自动删除
                if (result.success) {
                    const overlap = await reviewCrossFileOverlap(trx, tableName, fileHash);
                    const notices = describeCrossFileOverlap(overlap);
                    if (notices.length) result.notices = [...(result.notices || []), ...notices];
                    if (overlap?.suspectedRowIds.length) result.suspectedOverlapRowIds = overlap.suspectedRowIds;
                }
                logger.info(`[DataImporter] Import completed. Success=${result.success}, Count=${result.importedCount}`);

                if (options.forceImport) {
                    await removePreviousImportLogs(trx, options, fileHash);
                }

                await recordImportLog(trx, options, result, fileHash);

                options.onProgress?.({
                    phase: 'rebuilding_index',
                    message: 'Rebuilding index...',
                    processed: result.importedCount,
                    total: 0,
                });

                await dataSchema.ensureFtsTriggers(trx, tableName, options.dataType);
                return result;
            } catch (err: any) {
                logger.error(`[DataImporter] Parse failed: ${err.message}`);
                throw err;
            }
        });
    }

    static async importFromArray(caseKnex: Knex, options: ImportOptions): Promise<ImportResult> {
        if (!options.data || !Array.isArray(options.data)) {
            return { success: false, message: 'No data array provided' };
        }

        const dataSchema = getDataSchemaService();
        const tableName = await dataSchema.getTableName(options.dataType);
        const config = await getDataConfigService().getDataConfig();
        const typeConfig = config[options.dataType];

        return caseKnex.transaction(async (trx) => (
            this.importArrayWithTransaction(trx, tableName, options, typeConfig, dataSchema)
        ));
    }

    static async validateFromArray(caseKnex: Knex, options: ImportOptions): Promise<ImportResult> {
        if (!options.data || !Array.isArray(options.data)) {
            return { success: false, message: 'No data array provided' };
        }

        const dataSchema = getDataSchemaService();
        const tableName = await dataSchema.getTableName(options.dataType);
        const config = await getDataConfigService().getDataConfig();
        const typeConfig = config[options.dataType];
        let validationResult: ImportResult | undefined;

        try {
            await caseKnex.transaction(async (trx) => {
                await dataSchema.ensureTableExists(trx, tableName, options.dataType);
                validationResult = await this.importArrayWithTransaction(
                    trx,
                    tableName,
                    options,
                    typeConfig,
                    dataSchema,
                    { allowAbsentRequiredBankSourceFields: true },
                );
                throw new DryRunRollback();
            });
        } catch (error) {
            if (!(error instanceof DryRunRollback)) throw error;
        }

        if (!validationResult) {
            throw new Error('适配器样本验证未生成导入结果');
        }
        return validationResult;
    }

    private static async importArrayWithTransaction(
        trx: Knex.Transaction,
        tableName: string,
        options: ImportOptions,
        typeConfig: any,
        dataSchema: any,
        validationOptions: DataMappingValidationOptions = {},
    ): Promise<ImportResult> {
            const totalRows = options.data!.length;
            let processedCount = 0;
            let insertedCount = 0;
            let duplicateCount = 0;
            const duplicateDetails: any[] = [];
            const skippedRows = options.skippedRows || [];

            await dataSchema.dropFtsTriggers(trx, tableName);

            try {
                const chunkSize = 1000;
                let currentChunk: any[] = [];

                for (let i = 0; i < totalRows; i++) {
                    const mapped = DataMapper.mapRow(
                        options.data![i],
                        options.mapping || {},
                        options.customValues || {},
                        typeConfig,
                        skippedRows,
                        options.columnSplits,
                        options.debitCreditMappings,
                        validationOptions,
                    );

                    if (mapped) {
                        // 携带源行号计算哈希：同值不同行的真实交易不再被误判为重复，
                        // 而同一文件的整体重复导入仍能被检出（行号一致 → 哈希一致）
                        const sourceRowMarker = String((options.data![i] as any)?._rowNumber ?? i + 1);
                        BatchIngestor.setSourceRowMarker(mapped, undefined, sourceRowMarker);
                        mapped.row_hash = BatchIngestor.calculateRowHash(
                            mapped,
                            options.dataType,
                            typeConfig,
                            { sourceRowMarker },
                        );
                        currentChunk.push(mapped);
                    }

                    if (currentChunk.length >= chunkSize || i === totalRows - 1) {
                        if (currentChunk.length === 0) {
                            continue;
                        }

                        options.onProgress?.({
                            phase: 'importing',
                            message: `Importing data... (${processedCount + currentChunk.length}/${totalRows})`,
                            processed: processedCount,
                            total: totalRows,
                            imported: insertedCount,
                            duplicates: duplicateCount,
                        });

                        const batchResult = await BatchIngestor.insertBatch(
                            trx,
                            tableName,
                            currentChunk,
                            options.dataType,
                            typeConfig,
                            { forceRowImport: options.forceRowImport, overwrite: options.overwrite },
                        );

                        insertedCount += batchResult.inserted;
                        duplicateCount += batchResult.duplicates;
                        if (batchResult.duplicateDetails?.length) {
                            BatchIngestor.appendDuplicateSamples(duplicateDetails, batchResult.duplicateDetails);
                        }

                        processedCount += currentChunk.length;
                        currentChunk = [];
                    }
                }
            } finally {
                await dataSchema.ensureFtsTriggers(trx, tableName, options.dataType);
            }

            options.onProgress?.({
                phase: 'completed',
                message: 'Import completed!',
                processed: totalRows,
                total: totalRows,
                imported: insertedCount,
                duplicates: duplicateCount,
            });

            return {
                success: true,
                importedCount: insertedCount,
                duplicateCount,
                totalCount: totalRows,
                duplicateDetails,
                skippedCount: skippedRows.length,
                validationErrors: skippedRows,
            };
    }

    static async calculateFileHash(filePath: string): Promise<string> {
        return BatchIngestor.calculateFileHash(filePath);
    }

    static deduplicateInBatch(data: any[]): { unique: any[]; duplicateCount: number } {
        const unique: any[] = [];
        const seen = new Set<string>();
        let duplicateCount = 0;

        for (const row of data) {
            if (row.row_hash && seen.has(row.row_hash)) {
                duplicateCount++;
                continue;
            }

            if (row.row_hash) {
                seen.add(row.row_hash);
            }
            unique.push(row);
        }

        return { unique, duplicateCount };
    }

    private static validatePersonalInfoFileSize(filePath: string, dataType: string): ImportResult | null {
        if (dataType !== 'personal_info') {
            return null;
        }

        const fileSizeInMB = fs.statSync(filePath).size / (1024 * 1024);
        if (fileSizeInMB <= 50) {
            return null;
        }

        return {
            success: false,
            message: `File is too large (${fileSizeInMB.toFixed(2)}MB). Personal info imports with images are limited to 50MB.`,
        };
    }

    private static async prepareTargetTable(
        dataSchema: any,
        trx: Knex.Transaction,
        tableName: string,
        dataType: string,
    ): Promise<void> {
        try {
            await dataSchema.ensureTableExists(trx, tableName, dataType);
            await dataSchema.dropFtsTriggers(trx, tableName);
        } catch (err: any) {
            logger.error(`[DataImporter] Table check failed: ${err.message}`);
            throw err;
        }
    }

    private static async checkDuplicateImport(
        trx: Knex.Transaction,
        options: ImportOptions,
        fileHash: string,
    ): Promise<ImportResult | null> {
        const existingLog = await findSuccessfulImportLog(trx, options, fileHash);
        if (!existingLog) {
            return null;
        }
        if (Number(existingLog.imported_count || 0) === 0) {
            logger.info(`[DataImporter] Ignoring zero-row import log for retry (Hash: ${fileHash}).`);
            return null;
        }

        if (options.forceImport) {
            logger.warn(`[DataImporter] Duplicate file detected (Hash: ${fileHash}), but forceImport is true. Proceeding.`);
            return null;
        }

        logger.warn(`[DataImporter] Duplicate file detected (Hash: ${fileHash}). Skipping.`);
        return createDuplicateImportResult(fileHash);
    }
}
