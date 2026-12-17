import fs from 'fs';
import type { Knex } from 'knex';
import ExcelJS from 'exceljs';
import { getContainer, getTypes } from '../../../di/lazyContainer';
import * as logger from '../../../utils/logger';
import { ImportOptions, ImportResult } from '../../ImportTypes';
import { DataConfigService } from '../../DataConfigService';
import { DataMapper } from '../../processors/DataMapper';
import { BatchIngestor } from '../../processors/BatchIngestor';
import { SheetOrientationDetector } from '../SheetOrientationDetector';
import {
    countBankContextValues,
    extractBankContextValuesFromRowValues,
    mergeBankContextValues,
    type BankStatementContextValues,
} from '../bankStatementContext';
import { normalizeWithBestBankStatementAdapter } from '../bank-statement-adapters/registry';
import { dedupeTableHeaders } from '../bank-statement-adapters/adapterUtils';

const DETECTION_BUFFER_LIMIT = 1000;
const INSERT_BATCH_SIZE = 500;

interface StreamImportState {
    batch: any[];
    totalImported: number;
    totalDuplicates: number;
    totalRows: number;
    duplicateDetails: any[];
}

interface HorizontalTableState {
    sheetName?: string;
    tableHeaders: Record<string, string>;
    tableMapping: Record<string, any>;
    headerRowIndex: number;
    baseContextValues: BankStatementContextValues;
}

interface HorizontalMappingResult {
    mappedRows: any[];
    activeContextValues: BankStatementContextValues;
}

/**
 * ExcelJS 对公式、富文本、超链接、错误单元格返回对象，直接 String() 会得到 "[object Object]"。
 * 公式取缓存的计算结果，富文本拼接文字，超链接取显示文字，错误取错误码（如 "#N/A"）。
 */
function unwrapCellValue(value: unknown): unknown {
    if (value === null || value === undefined || typeof value !== 'object' || value instanceof Date) {
        return value;
    }
    const cellValue = value as Record<string, any>;
    if ('formula' in cellValue || 'sharedFormula' in cellValue) {
        // 没有缓存结果（文件未经 Excel 重新计算）时当作空值，交给必填校验处理
        return cellValue.result === undefined ? '' : unwrapCellValue(cellValue.result);
    }
    if (Array.isArray(cellValue.richText)) {
        return cellValue.richText.map((part: any) => String(part?.text ?? '')).join('');
    }
    if ('hyperlink' in cellValue || 'text' in cellValue) {
        return unwrapCellValue(cellValue.text);
    }
    if ('error' in cellValue) {
        return String(cellValue.error ?? '');
    }
    return value;
}

export function readStreamRow(row: any): any[] {
    const rowData: any[] = [];
    row.eachCell({ includeEmpty: true }, (cell: any, colNumber: number) => {
        if (cell.type === ExcelJS.ValueType.Number && (cell as any).text) {
            const numVal = cell.value as number;
            rowData[colNumber] = numVal > 0 && numVal < 73050 ? numVal : (cell as any).text;
        } else if (cell.type === ExcelJS.ValueType.String) {
            rowData[colNumber] = cell.value;
        } else {
            rowData[colNumber] = unwrapCellValue(cell.value);
        }
    });
    return rowData;
}

function normalizeCell(value: unknown): string {
    return String(value ?? '').trim().replace(/[:：]$/, '');
}

function countNonEmptyCells(values: any[]): number {
    return values.filter(value => normalizeCell(value).length > 0).length;
}

function getConfidentRowContext(row: { values: any[] }): BankStatementContextValues | null {
    if (countNonEmptyCells(row.values) > 8) return null;
    const context = extractBankContextValuesFromRowValues(row.values);
    return countBankContextValues(context) >= 2 ? context : null;
}

function isRepeatedHeaderRow(row: { values: any[] }, tableState: HorizontalTableState): boolean {
    const headerEntries = Object.entries(tableState.tableHeaders);
    if (headerEntries.length === 0) return false;

    let matches = 0;
    headerEntries.forEach(([colIdx, header]) => {
        const cellValue = normalizeCell(row.values[Number(colIdx)]);
        if (cellValue && cellValue === normalizeCell(header)) {
            matches++;
        }
    });

    return matches >= Math.max(2, Math.ceil(headerEntries.length * 0.6));
}

function buildBaseContextValues(bufferedRows: any[], headerRowIndex: number): BankStatementContextValues {
    if (headerRowIndex <= 0) return {};
    return mergeBankContextValues(
        bufferedRows
            .slice(0, headerRowIndex)
            .map(row => extractBankContextValuesFromRowValues(row.values)),
    );
}

function mapHorizontalRow(
    row: { number: number; values: any[] },
    tableState: HorizontalTableState,
    typeConfig: any,
    options: ImportOptions,
    skippedRows: any[],
    contextValues: BankStatementContextValues = {},
): any | null {
    const rowObj: any = {};
    let isEmpty = true;

    const mappedHeaderNames = new Set(Object.values(tableState.tableMapping || {}).flat());

    Object.keys(tableState.tableHeaders).forEach((colIdx: any) => {
        const headerName = tableState.tableHeaders[colIdx];
        const value = row.values[colIdx];
        if (value !== null && value !== undefined && value !== '') {
            isEmpty = false;
            rowObj[headerName] = value;
        } else if (mappedHeaderNames.has(headerName)) {
            rowObj[headerName] = '';
        }
    });

    if (isEmpty) {
        return null;
    }

    rowObj._rowNumber = row.number;
    const mapped = DataMapper.mapRow(
        rowObj,
        tableState.tableMapping,
        { ...contextValues, ...(options.customValues || {}) },
        typeConfig,
        skippedRows,
        options.columnSplits,
        options.debitCreditMappings,
    );
    // 与 LegacyExcelParser 用同一格式（工作表:Excel 行号），流式解析失败回退时已写入的批次能被识别为重复
    if (mapped) BatchIngestor.setSourceRowMarker(mapped, tableState.sheetName, row.number);
    return mapped;
}

function detectHorizontalTable(
    bufferedRows: any[],
    typeConfig: any,
    options: ImportOptions,
    sheetName?: string,
): HorizontalTableState {
    const adapted = normalizeWithBestBankStatementAdapter({
        filePath: options.sourceFile,
        sheetName,
        rows: bufferedRows,
    });

    if (adapted) {
        logger.info(`[ExcelParser] Using bank statement adapter: ${adapted.adapterName}`);
        return {
            sheetName,
            tableHeaders: adapted.tableHeaders,
            headerRowIndex: adapted.headerRowIndex,
            baseContextValues: buildBaseContextValues(bufferedRows, adapted.headerRowIndex),
            tableMapping: SheetOrientationDetector.buildFieldMapping(
                adapted.tableHeaders,
                typeConfig,
                options.mapping,
            ),
        };
    }

    const ctx = SheetOrientationDetector.buildConfigContext(typeConfig);
    const headerResult = SheetOrientationDetector.detectHeaderRow(bufferedRows, ctx);
    // 重名表头去重，避免行对象组装时后列覆盖前列
    const fallbackHeaders = dedupeTableHeaders(headerResult.headers);
    return {
        sheetName,
        tableHeaders: fallbackHeaders,
        headerRowIndex: headerResult.headerRowIndex,
        baseContextValues: buildBaseContextValues(bufferedRows, headerResult.headerRowIndex),
        tableMapping: SheetOrientationDetector.buildFieldMapping(
            fallbackHeaders,
            typeConfig,
            options.mapping,
        ),
    };
}

function mapBufferedHorizontalRows(
    bufferedRows: any[],
    tableState: HorizontalTableState,
    typeConfig: any,
    options: ImportOptions,
    skippedRows: any[],
): HorizontalMappingResult {
    const mappedRows: any[] = [];
    let activeContextValues = tableState.baseContextValues;

    for (let i = tableState.headerRowIndex + 1; i < bufferedRows.length; i++) {
        const row = bufferedRows[i];
        const rowContext = getConfidentRowContext(row);
        if (rowContext) {
            activeContextValues = mergeBankContextValues([rowContext, tableState.baseContextValues]);
            continue;
        }

        if (isRepeatedHeaderRow(row, tableState)) {
            continue;
        }

        const mapped = mapHorizontalRow(row, tableState, typeConfig, options, skippedRows, activeContextValues);
        if (mapped) {
            mappedRows.push(mapped);
        }
    }

    return { mappedRows, activeContextValues };
}

async function flushBatchIfNeeded(
    trx: Knex.Transaction,
    tableName: string,
    options: ImportOptions,
    typeConfig: any,
    state: StreamImportState,
    force: boolean = false,
): Promise<void> {
    if (state.batch.length === 0 || (!force && state.batch.length < INSERT_BATCH_SIZE)) {
        return;
    }

    const { inserted, duplicates, duplicateDetails } = await BatchIngestor.insertBatch(
        trx,
        tableName,
        state.batch,
        options.dataType,
        typeConfig,
        { forceRowImport: options.forceRowImport, overwrite: options.overwrite },
    );

    state.totalImported += inserted;
    state.totalDuplicates += duplicates;
    if (duplicateDetails) {
        BatchIngestor.appendDuplicateSamples(state.duplicateDetails, duplicateDetails);
    }
    state.batch = [];

    if (options.onProgress) {
        options.onProgress({
            imported: state.totalImported,
            duplicates: state.totalDuplicates,
            processed: state.totalRows,
            total: 0,
            phase: force ? 'completing' : 'importing',
        });
    }
}

function addMappedRows(state: StreamImportState, mappedRows: any[]): void {
    state.batch.push(...mappedRows);
    state.totalRows += mappedRows.length;
}

function detectBufferedRows(
    bufferedRows: any[],
    typeConfig: any,
    options: ImportOptions,
    skippedRows: any[],
    sheetName: string,
): {
    isVerticalForm: boolean;
    tableState: HorizontalTableState | null;
    mappedRows: any[];
    activeContextValues: BankStatementContextValues;
} {
    const ctx = SheetOrientationDetector.buildConfigContext(typeConfig);
    const orientation = SheetOrientationDetector.detectOrientation(bufferedRows, ctx);
    logger.info(
        `[ExcelParser] Orientation for ${sheetName}: H=${orientation.horizontalMatchCount}, V=${orientation.verticalMatchCount}`,
    );

    if (orientation.isVerticalForm) {
        const transposedRow = SheetOrientationDetector.extractVerticalFormRow(bufferedRows, ctx);
        const formMapping = SheetOrientationDetector.buildFormMapping(transposedRow, typeConfig);
        const mapped = DataMapper.mapRow(
            transposedRow,
            formMapping,
            options.customValues || {},
            typeConfig,
            skippedRows,
            options.columnSplits,
            options.debitCreditMappings,
        );
        return {
            isVerticalForm: true,
            tableState: null,
            mappedRows: mapped ? [mapped] : [],
            activeContextValues: {},
        };
    }

    const tableState = detectHorizontalTable(bufferedRows, typeConfig, options, sheetName);
    const mappingResult = mapBufferedHorizontalRows(bufferedRows, tableState, typeConfig, options, skippedRows);
    return {
        isVerticalForm: false,
        tableState,
        mappedRows: mappingResult.mappedRows,
        activeContextValues: mappingResult.activeContextValues,
    };
}

async function consumeWorksheetRows(worksheetReader: any): Promise<void> {
    for await (const _row of worksheetReader) {
        // Consume the stream so ExcelJS can continue to the next worksheet.
    }
}

export async function parseExcelStream(
    trx: Knex.Transaction,
    tableName: string,
    options: ImportOptions,
): Promise<ImportResult> {
    const stream = fs.createReadStream(options.sourceFile!);
    const workbookReader = new ExcelJS.stream.xlsx.WorkbookReader(stream, {
        entries: 'emit',
        sharedStrings: 'cache',
    });

    const config = await getContainer().get<DataConfigService>(getTypes().DataConfigService).getDataConfig();
    const typeConfig = config[options.dataType];
    const skippedRows: any[] = options.skippedRows || [];
    const state: StreamImportState = {
        batch: [],
        totalImported: 0,
        totalDuplicates: 0,
        totalRows: 0,
        duplicateDetails: [],
    };

    let sheetMatched = false;
    let isVerticalForm = false;

    for await (const worksheetReader of workbookReader) {
        const sheetName = (worksheetReader as any).name;
        if (options.sheetName && sheetName !== options.sheetName) {
            await consumeWorksheetRows(worksheetReader);
            continue;
        }

        sheetMatched = true;
        const bufferedRows: any[] = [];
        let detectionComplete = false;
        let tableState: HorizontalTableState | null = null;
        let activeContextValues: BankStatementContextValues = {};

        for await (const row of worksheetReader) {
            const rowObj = { number: row.number, values: readStreamRow(row) };

            if (!detectionComplete) {
                if (bufferedRows.length < DETECTION_BUFFER_LIMIT && rowObj.values.length > 0) {
                    bufferedRows.push(rowObj);
                }

                if (bufferedRows.length >= DETECTION_BUFFER_LIMIT) {
                    const detection = detectBufferedRows(bufferedRows, typeConfig, options, skippedRows, sheetName);
                    isVerticalForm = detection.isVerticalForm;
                    tableState = detection.tableState;
                    activeContextValues = detection.activeContextValues;
                    addMappedRows(state, detection.mappedRows);
                    detectionComplete = true;
                    bufferedRows.length = 0;
                    await flushBatchIfNeeded(trx, tableName, options, typeConfig, state);
                }

                continue;
            }

            if (!isVerticalForm && tableState) {
                const rowContext = getConfidentRowContext(rowObj);
                if (rowContext) {
                    activeContextValues = mergeBankContextValues([rowContext, tableState.baseContextValues]);
                    continue;
                }

                if (isRepeatedHeaderRow(rowObj, tableState)) {
                    continue;
                }

                const mapped = mapHorizontalRow(
                    rowObj,
                    tableState,
                    typeConfig,
                    options,
                    skippedRows,
                    activeContextValues,
                );
                if (mapped) {
                    addMappedRows(state, [mapped]);
                }
                await flushBatchIfNeeded(trx, tableName, options, typeConfig, state);
            }
        }

        if (!detectionComplete && bufferedRows.length > 0) {
            const detection = detectBufferedRows(bufferedRows, typeConfig, options, skippedRows, sheetName);
            isVerticalForm = detection.isVerticalForm;
            addMappedRows(state, detection.mappedRows);
        }
    }

    await flushBatchIfNeeded(trx, tableName, options, typeConfig, state, true);

    if (options.sheetName && !sheetMatched) {
        return { success: false, message: `Sheet "${options.sheetName}" not found.` };
    }

    return {
        success: true,
        importedCount: state.totalImported,
        duplicateCount: state.totalDuplicates,
        totalCount: state.totalRows + skippedRows.length,
        skippedCount: skippedRows.length,
        validationErrors: skippedRows,
        duplicateDetails: state.duplicateDetails,
        message: state.totalImported > 0 && isVerticalForm ? '成功导入表单数据' : undefined,
    };
}
