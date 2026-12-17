import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import ExcelJS from 'exceljs';
import type { InspectResult } from '../../ImportTypes';
// @ts-ignore
import FormTableParser from '../../FormTableParser';
import {
    buildContextDisplayRows,
    countBankContextValues,
    extractBankContextValuesFromRowValues,
} from '../bankStatementContext';
import {
    executeBestWorkbookBankStatementAdapter,
    normalizeWithBestBankStatementAdapter,
} from '../bank-statement-adapters/registry';
import type { BankStatementSheetSnapshot } from '../bank-statement-adapters/types';

const INSPECT_MAX_BUFFER = 50;
const TABLE_HEADER_HINTS = [
    '账号',
    '卡号',
    '交易',
    '流水',
    '摘要',
    '金额',
    '余额',
    '借贷',
    '对方',
    '账户',
    '客户',
    '证件',
    '开户',
];

function toRowValues(row: any): any[] {
    const rowData: any[] = [];
    row.eachCell({ includeEmpty: true }, (cell: any, colNumber: number) => {
        rowData[colNumber] = cell.value;
    });
    return rowData;
}

function countNonEmptyCells(values: any[]): number {
    return values.filter((value: any) => (
        value !== null
        && value !== undefined
        && String(value).trim() !== ''
    )).length;
}

function hasHeaderHint(value: unknown): boolean {
    const text = String(value ?? '').trim();
    if (!text) return false;
    return TABLE_HEADER_HINTS.some(hint => text.includes(hint));
}

function scoreHeaderRow(row: any): number {
    const nonEmptyCount = countNonEmptyCells(row.values);
    if (nonEmptyCount === 0) return 0;

    const hintCount = row.values.filter(hasHeaderHint).length;
    return (hintCount * 10) + Math.min(nonEmptyCount, 30);
}

function findHeaderRow(bufferedRows: any[]): number {
    const scanLimit = Math.min(bufferedRows.length, INSPECT_MAX_BUFFER);
    let bestIndex = -1;
    let bestScore = 0;

    for (let i = 0; i < scanLimit; i++) {
        const row = bufferedRows[i];
        const score = scoreHeaderRow(row);

        if (score > bestScore) {
            bestScore = score;
            bestIndex = i;
        }
    }

    return bestIndex >= 0 ? bestIndex : (bufferedRows.length > 0 ? 0 : -1);
}

function normalizeCell(value: unknown): string {
    return String(value ?? '').trim().replace(/[:：]$/, '');
}

function isRepeatedHeaderRow(row: any, headers: string[]): boolean {
    if (!headers.length) return false;

    let matches = 0;
    row.values.forEach((value: unknown, colIdx: number) => {
        const headerIdx = colIdx - 1;
        if (headerIdx >= 0 && normalizeCell(value) && normalizeCell(value) === headers[headerIdx]) {
            matches++;
        }
    });

    return matches >= Math.max(2, Math.ceil(headers.length * 0.6));
}

function isContextOnlyRow(row: any): boolean {
    return countNonEmptyCells(row.values) <= 8
        && countBankContextValues(extractBankContextValuesFromRowValues(row.values)) >= 2;
}

function buildFormInspectResult(
    filePath: string,
    fileName: string,
    sheetName: string,
    matrix: any[][],
): InspectResult {
    const formData = FormTableParser.parseFormStyleMatrix(matrix);
    const standardData = FormTableParser.convertToPreviewFormat(formData);
    const displayNames = FormTableParser.getHeaderDisplayNames();
    const fieldKeys = Object.keys(standardData).filter(key => key !== 'extra_data');
    const displayHeaders = fieldKeys.map(key => displayNames[key] || key);
    const previewRow: any = {};

    fieldKeys.forEach(key => {
        previewRow[displayNames[key] || key] = standardData[key] || '';
    });

    return {
        filePath,
        fileName,
        sheetName,
        headers: displayHeaders,
        signature: crypto.createHash('md5').update(fieldKeys.join('|')).digest('hex'),
        rowCount: 1,
        preview: [previewRow],
        isFormStyle: true,
        formData: standardData,
    };
}

function buildTableInspectResult(
    filePath: string,
    fileName: string,
    sheetName: string,
    bufferedRows: any[],
): InspectResult {
    const adapted = normalizeWithBestBankStatementAdapter({
        filePath,
        fileName,
        sheetName,
        rows: bufferedRows,
    });

    if (adapted) {
        const preview = adapted.dataRows.map(row => {
            const previewRow: any = {};
            Object.entries(adapted.tableHeaders).forEach(([colIdx, header]) => {
                previewRow[header] = row.values[Number(colIdx)];
            });
            return previewRow;
        });

        return {
            filePath,
            fileName,
            sheetName,
            headers: adapted.headers.filter((header: string) => header),
            signature: crypto.createHash('md5').update(adapted.headers.join('|')).digest('hex'),
            rowCount: adapted.dataRows.length,
            preview,
            contextRows: adapted.contextRows,
            adapterId: adapted.adapterId,
            adapterName: adapted.adapterName,
            adapterWarnings: adapted.warnings,
            recommendedTemplateId: adapted.recommendedTemplateId,
        };
    }

    const headerRowIndex = findHeaderRow(bufferedRows);
    const headerRow = headerRowIndex >= 0 ? bufferedRows[headerRowIndex].values : [];
    const headers = headerRow.slice(1).map((value: any) => value ? String(value).trim() : '');
    const contextRows = buildContextDisplayRows(bufferedRows
        .filter((row, index) => index < headerRowIndex || isContextOnlyRow(row))
        .map(row => row.values));
    const preview = bufferedRows.slice(headerRowIndex + 1)
        .filter(row => (
            countNonEmptyCells(row.values) > 0
            && !isRepeatedHeaderRow(row, headers)
            && !isContextOnlyRow(row)
        ))
        .map(row => {
        const previewRow: any = {};
        row.values.forEach((value: any, colIdx: number) => {
            const headerIdx = colIdx - 1;
            if (headerIdx >= 0 && headers[headerIdx]) {
                previewRow[headers[headerIdx]] = value;
            }
        });
        return previewRow;
    });

    return {
        filePath,
        fileName,
        sheetName,
        headers: headers.filter((header: string) => header),
        signature: crypto.createHash('md5').update(headers.join('|')).digest('hex'),
        rowCount: 0,
        preview,
        contextRows,
    };
}

export async function inspectExcelFile(filePath: string): Promise<InspectResult[]> {
    const results: InspectResult[] = [];
    const snapshots: BankStatementSheetSnapshot[] = [];
    const fileName = path.basename(filePath);
    const stream = fs.createReadStream(filePath);
    const workbookReader = new ExcelJS.stream.xlsx.WorkbookReader(stream, {
        entries: 'emit',
        sharedStrings: 'cache',
        worksheets: 'emit',
    });

    for await (const worksheetReader of workbookReader) {
        const sheetName = (worksheetReader as any).name;
        const bufferedRows: any[] = [];

        for await (const row of worksheetReader) {
            if (bufferedRows.length < INSPECT_MAX_BUFFER) {
                bufferedRows.push({ number: row.number, values: toRowValues(row) });
            }
        }

        if (bufferedRows.length === 0) {
            continue;
        }

        snapshots.push({ filePath, fileName, sheetName, rows: bufferedRows });

        const matrix = bufferedRows.map(row => row.values.slice(1));
        const tableResult = buildTableInspectResult(filePath, fileName, sheetName, bufferedRows);
        const isFormStyle = !tableResult.adapterId
            && FormTableParser.isFormStyleLayoutMatrix(matrix);
        results.push(isFormStyle
            ? buildFormInspectResult(filePath, fileName, sheetName, matrix)
            : tableResult);
    }

    try {
        const execution = executeBestWorkbookBankStatementAdapter(snapshots);
        if (execution && execution.records.length > 0) {
            const transactionSheetNames = new Set(execution.datasetSummaries
                .filter(dataset => dataset.role === 'transaction')
                .flatMap(dataset => dataset.sheetNames));
            results.forEach(result => {
                if (!transactionSheetNames.has(result.sheetName || '')) return;
                result.adapterId = execution.adapterId;
                result.adapterName = execution.adapterName;
                result.adapterWarnings = [...execution.warnings, ...execution.errors];
                result.recommendedTemplateId = execution.recommendedTemplateId;
            });
        }
    } catch {
        // 工作簿级检测失败不应阻断普通 Excel 预览。
    }

    return results;
}
