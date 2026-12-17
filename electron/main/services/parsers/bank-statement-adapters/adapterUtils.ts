import {
    buildContextDisplayRows,
    countBankContextValues,
    extractBankContextValuesFromRowValues,
} from '../bankStatementContext';
import type { BankStatementRowSnapshot } from './types';

export function toDisplayText(value: unknown): string {
    if (value === undefined || value === null) return '';
    if (value instanceof Date) return value.toISOString();
    if (typeof value !== 'object') return String(value).trim();

    const record = value as Record<string, any>;
    if (typeof record.text === 'string') return record.text.trim();
    if (Array.isArray(record.richText)) {
        return record.richText.map(part => typeof part?.text === 'string' ? part.text : '').join('').trim();
    }
    if (record.result !== undefined) return toDisplayText(record.result);
    return String(value).trim();
}

export function normalizeText(value: unknown): string {
    return toDisplayText(value)
        .toLowerCase()
        .replace(/\s+/g, '')
        .replace(/[：:|｜\/\\\-_.()[\]（）【】]/g, '');
}

export function nonEmptyValues(row: BankStatementRowSnapshot): string[] {
    return row.values
        .map(toDisplayText)
        .filter(value => value.length > 0);
}

export function rowIncludes(row: BankStatementRowSnapshot, expected: string): boolean {
    const normalizedExpected = normalizeText(expected);
    return row.values.some(value => normalizeText(value) === normalizedExpected);
}

export function rowIncludesAny(row: BankStatementRowSnapshot, expected: string[]): boolean {
    return expected.some(item => rowIncludes(row, item));
}

export function countHeaderMatches(row: BankStatementRowSnapshot, expectedHeaders: string[]): number {
    return expectedHeaders.filter(header => rowIncludes(row, header)).length;
}

function looksLikeDateCellText(value: string): boolean {
    if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}([T ]|$)/.test(value)) return true;
    if (/^\d{4}年\d{1,2}月\d{1,2}日/.test(value)) return true;
    if (/^\d{8}$/.test(value) || /^\d{14}$/.test(value)) {
        const year = Number(value.slice(0, 4));
        const month = Number(value.slice(4, 6));
        const day = Number(value.slice(6, 8));
        return year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31;
    }
    return false;
}

function looksLikeAmountCellText(value: string): boolean {
    // 带小数的数值是强金额特征；卡号/证件号等长数字串不带小数，不会误命中
    return /^[-+－−]?[\d,]+\.\d{1,2}$/.test(value);
}

export function isContextRow(row: BankStatementRowSnapshot): boolean {
    const values = nonEmptyValues(row);
    if (values.length > 8) return false;
    // 同时含日期与金额特征的行几乎必然是交易数据行。
    // 上下文提取会把任意 18 位数字识别为证件号、12-23 位数字识别为卡号，
    // 窄表（列数少）的真实交易行若不做此排除会被误判为上下文行而静默丢弃。
    if (values.some(looksLikeDateCellText) && values.some(looksLikeAmountCellText)) return false;
    return countBankContextValues(extractBankContextValuesFromRowValues(row.values)) >= 2;
}

/**
 * 重名表头去重：后续同名列追加 _2/_3 序号。
 * 若不去重，按表头名组装行对象时后列会覆盖前列（多级表头/重名列的数据静默丢失）。
 */
export function dedupeTableHeaders(headers: Record<string, string>): Record<string, string> {
    const seen = new Map<string, number>();
    const result: Record<string, string> = {};
    Object.entries(headers)
        .sort(([left], [right]) => Number(left) - Number(right))
        .forEach(([colIdx, text]) => {
            const count = seen.get(text) || 0;
            seen.set(text, count + 1);
            result[colIdx] = count === 0 ? text : `${text}_${count + 1}`;
        });
    return result;
}

export function buildTableHeaders(row: BankStatementRowSnapshot): Record<string, string> {
    const tableHeaders: Record<string, string> = {};
    row.values.forEach((value, colIdx) => {
        const text = toDisplayText(value);
        if (text) tableHeaders[String(colIdx)] = text;
    });
    return dedupeTableHeaders(tableHeaders);
}

export function buildHeadersFromTableHeaders(tableHeaders: Record<string, string>): string[] {
    return Object.entries(tableHeaders)
        .sort(([left], [right]) => Number(left) - Number(right))
        .map(([, header]) => header);
}

export function isEmptyDataRow(row: BankStatementRowSnapshot): boolean {
    return nonEmptyValues(row).length === 0;
}

function looksLikeContextLabel(label: string): boolean {
    return label.length <= 120
        && !/^[-+]?\d[\d,]*(?:\.\d+)?$/.test(label)
        && !/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(label);
}

function extractInlineContextPair(text: string): [string, string] | null {
    const match = text.match(/^([^：:]{1,120})[：:]\s*(.+)$/);
    if (!match) return null;

    const label = match[1].trim();
    const value = match[2].trim();
    return looksLikeContextLabel(label) && value ? [label, value] : null;
}

function extractGenericContextValues(values: unknown[]): Record<string, string> {
    const context: Record<string, string> = {};

    for (let index = 0; index < values.length;) {
        const label = toDisplayText(values[index]);
        if (!label) {
            index++;
            continue;
        }

        const inlinePair = extractInlineContextPair(label);
        if (inlinePair) {
            context[inlinePair[0]] = inlinePair[1];
            index++;
            continue;
        }

        if (index >= values.length - 1) break;
        const value = toDisplayText(values[index + 1]);
        if (looksLikeContextLabel(label) && value) {
            context[label] = value;
            index += 2;
            continue;
        }
        index++;
    }

    return context;
}

export function collectContextRows(
    rows: BankStatementRowSnapshot[],
    headerRowIndex: number,
    options: {
        includeRowsBeforeHeader?: boolean;
        includeContextRowsAfterHeader?: boolean;
    } = {
        includeRowsBeforeHeader: true,
        includeContextRowsAfterHeader: true,
    },
): Record<string, string>[] {
    const selectedRows = rows.filter((row, index) => (
        (options.includeRowsBeforeHeader === true && index < headerRowIndex)
        || (options.includeContextRowsAfterHeader === true && index > headerRowIndex && isContextRow(row))
    ));

    return selectedRows
        .map(row => ({
            ...extractGenericContextValues(row.values),
            ...(buildContextDisplayRows([row.values])[0] || {}),
        }))
        .filter(row => Object.keys(row).length > 0);
}
