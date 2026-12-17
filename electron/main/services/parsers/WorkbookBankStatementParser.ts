import type { Knex } from 'knex';
import { getContainer, getTypes } from '../../di/lazyContainer';
import type {
    DataImportColumnSplit,
    DataImportDebitCreditMappings,
    DataImportMapping,
    DataImportValidationError,
} from '../../../common/types';
import { resolveColumnSplitOverrides } from '../../../common/importColumnSplit';
import { resolveDebitCreditMappingOverrides } from '../../../common/importDebitCreditMapping';
import type { ImportOptions, ImportResult } from '../ImportTypes';
import { DataConfigService } from '../DataConfigService';
import { DataMapper } from '../processors/DataMapper';
import { BatchIngestor } from '../processors/BatchIngestor';
import {
    executeBestWorkbookBankStatementAdapter,
    executeWorkbookBankStatementAdapter,
    hasBankStatementAdapterRegistration,
    hasWorkbookBankStatementAdapters,
    isWorkbookBankStatementAdapter,
    matchesAnyWorkbookBankStatementAdapter,
} from './bank-statement-adapters/registry';
import { readBankStatementSampleSnapshots } from './bank-statement-adapters/sampleReader';
import type { WorkbookAdapterExecutionResult } from './bank-statement-adapters/workbookPlan';

const INSERT_BATCH_SIZE = 500;

function mergeResolvedMapping(
    execution: WorkbookAdapterExecutionResult,
    requestedMapping: DataImportMapping | undefined,
): DataImportMapping {
    const mapping: DataImportMapping = {
        ...execution.mapping,
        ...(requestedMapping || {}),
    };
    const resolvedFields = new Set(
        execution.records.flatMap(record => Object.keys(record.evidence)),
    );
    resolvedFields.forEach(fieldKey => {
        const existing = mapping[fieldKey];
        if (Array.isArray(existing)) {
            mapping[fieldKey] = [fieldKey, ...existing.filter(item => item !== fieldKey)];
        } else if (existing && existing !== fieldKey) {
            mapping[fieldKey] = [fieldKey, existing];
        } else {
            mapping[fieldKey] = fieldKey;
        }
    });
    return mapping;
}

export function mapWorkbookExecutionRecords(
    execution: WorkbookAdapterExecutionResult,
    options: Pick<ImportOptions, 'mapping' | 'customValues' | 'columnSplits' | 'debitCreditMappings'>,
    typeConfig: any,
    skippedRows: DataImportValidationError[],
): any[] {
    const mapping = mergeResolvedMapping(execution, options.mapping);
    const customValues = {
        ...execution.customValues,
        ...(options.customValues || {}),
    };
    const columnSplits: DataImportColumnSplit[] = resolveColumnSplitOverrides(
        execution.columnSplits,
        options.columnSplits,
    );
    const debitCreditMappings: DataImportDebitCreditMappings = resolveDebitCreditMappingOverrides(
        execution.debitCreditMappings,
        options.debitCreditMappings,
    );
    return execution.records
        .map((record) => {
            const mapped = DataMapper.mapRow(
                record.values,
                mapping,
                customValues,
                typeConfig,
                skippedRows,
                columnSplits,
                debitCreditMappings,
            );
            if (mapped) BatchIngestor.setSourceRowMarker(mapped, record.sheetName, record.rowNumber);
            return mapped;
        })
        .filter(Boolean);
}

export async function parseWorkbookBankStatementIfMatched(
    trx: Knex.Transaction,
    tableName: string,
    options: ImportOptions,
): Promise<ImportResult | null> {
    if (options.dataType !== 'bank' || !options.sourceFile) {
        return null;
    }

    if (options.adapterId && !hasBankStatementAdapterRegistration(options.adapterId)) {
        return {
            success: false,
            message: `已选择的适配器 ${options.adapterId} 不存在或尚未加载`,
            importedCount: 0,
            duplicateCount: 0,
            totalCount: 0,
            skippedCount: 0,
        };
    }

    const selectedWorkbookAdapter = isWorkbookBankStatementAdapter(options.adapterId);
    if (options.adapterId && !selectedWorkbookAdapter) return null;
    if (!hasWorkbookBankStatementAdapters()) return null;
    let execution: WorkbookAdapterExecutionResult | null;
    try {
        // 未显式选择适配器时先做轻量探测（每 Sheet 前 100 行）：
        // 命中判定只依赖表头与上下文行，未命中的普通银行文件直接回落流式解析，
        // 不再为"可能存在的 v2 适配器"支付整簿解析成本
        if (!selectedWorkbookAdapter) {
            const probeSnapshots = readBankStatementSampleSnapshots(options.sourceFile, { profile: 'probe' });
            if (!matchesAnyWorkbookBankStatementAdapter(probeSnapshots, options.sheetName)) {
                return null;
            }
        }
        // 正式导入使用 import 档位（更高的行数/体积上限），样本档位的 2 万行上限会让真实调证流水直接失败
        const snapshots = readBankStatementSampleSnapshots(options.sourceFile, { profile: 'import' });
        execution = selectedWorkbookAdapter
            ? executeWorkbookBankStatementAdapter(options.adapterId!, snapshots, options.sheetName)
            : executeBestWorkbookBankStatementAdapter(snapshots, options.sheetName);
    } catch (error: any) {
        if (selectedWorkbookAdapter) {
            return { success: false, message: error?.message || '工作簿适配器读取失败' };
        }
        return null;
    }
    if (!execution) return null;
    if (selectedWorkbookAdapter && !execution.matched) {
        return {
            success: false,
            message: `当前文件未命中已选择的适配器 ${options.adapterId}`,
            importedCount: 0,
            duplicateCount: 0,
            totalCount: 0,
            skippedCount: 0,
        };
    }
    // Adapter-level errors can describe ambiguous fields on otherwise valid
    // candidate rows. Keep those rows for DataMapper so users can correct
    // them instead of losing the entire workbook import.
    if (execution.errors.length > 0 && execution.records.length === 0) {
        return {
            success: false,
            message: execution.errors.slice(0, 10).join('；'),
            importedCount: 0,
            duplicateCount: 0,
            totalCount: execution.records.length,
            skippedCount: execution.records.length,
        };
    }

    const config = await getContainer()
        .get<DataConfigService>(getTypes().DataConfigService)
        .getDataConfig();
    const typeConfig = config[options.dataType];
    const skippedRows = options.skippedRows || [];
    const mappedRows = mapWorkbookExecutionRecords(execution, options, typeConfig, skippedRows);
    let importedCount = 0;
    let duplicateCount = 0;
    const duplicateDetails: any[] = [];

    for (let index = 0; index < mappedRows.length; index += INSERT_BATCH_SIZE) {
        const batch = mappedRows.slice(index, index + INSERT_BATCH_SIZE);
        const result = await BatchIngestor.insertBatch(
            trx,
            tableName,
            batch,
            options.dataType,
            typeConfig,
            { forceRowImport: options.forceRowImport, overwrite: options.overwrite },
        );
        importedCount += result.inserted;
        duplicateCount += result.duplicates;
        if (result.duplicateDetails) BatchIngestor.appendDuplicateSamples(duplicateDetails, result.duplicateDetails);
        options.onProgress?.({
            phase: 'importing',
            processed: Math.min(index + batch.length, mappedRows.length),
            total: mappedRows.length,
            imported: importedCount,
            duplicates: duplicateCount,
        });
    }

    const adapterIssueSummary = execution.errors.length > 0
        ? `适配器发现 ${execution.errors.length} 个字段关联问题，相关候选流水已进入字段校验`
        : undefined;

    return {
        success: true,
        message: skippedRows.length > 0
            ? '部分流水未通过字段校验'
            : adapterIssueSummary,
        importedCount,
        duplicateCount,
        totalCount: execution.records.length,
        skippedCount: skippedRows.length,
        validationErrors: skippedRows,
        skippedReasons: adapterIssueSummary ? [adapterIssueSummary] : undefined,
        duplicateDetails,
    };
}
