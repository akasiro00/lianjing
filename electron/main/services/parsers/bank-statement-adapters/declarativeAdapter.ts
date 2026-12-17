import {
    buildHeadersFromTableHeaders,
    buildTableHeaders,
    collectContextRows,
    countHeaderMatches,
    isContextRow,
    isEmptyDataRow,
    normalizeText,
    nonEmptyValues,
    rowIncludes,
} from './adapterUtils';
import type {
    DataRowsRule,
    DeclarativeBankStatementAdapterPackage,
    HeaderMatchRule,
} from './declarativeTypes';
import type {
    BankStatementAdapter,
    BankStatementAdapterMatch,
    BankStatementRowSnapshot,
    BankStatementSheetSnapshot,
    NormalizedBankStatementSheet,
} from './types';

const MAX_HEADER_COVERAGE_CONFIDENCE_PENALTY = 55;

function rowIncludesNormalizedText(row: BankStatementRowSnapshot, expected: string): boolean {
    const normalizedExpected = normalizeText(expected);
    if (!normalizedExpected) return false;

    return row.values.some(value => normalizeText(value).includes(normalizedExpected));
}

function rowsIncludeAnySubstring(rows: BankStatementRowSnapshot[], hints: string[] = []): boolean {
    return hints.some(hint => rows.some(row => rowIncludesNormalizedText(row, hint)));
}

function rowsIncludeAnyExact(rows: BankStatementRowSnapshot[], hints: string[] = []): boolean {
    return hints.some(hint => rows.some(row => rowIncludes(row, hint)));
}

function matchesRequiredHeaders(row: BankStatementRowSnapshot, requiredHeaders: string[] = []): boolean {
    return requiredHeaders.every(header => rowIncludes(row, header));
}

export function calculateHeaderMatchConfidence(
    row: BankStatementRowSnapshot,
    rule: HeaderMatchRule,
    configuredConfidence: number,
): number {
    if (rule.expectedHeaders.length === 0) return configuredConfidence;

    const coverage = countHeaderMatches(row, rule.expectedHeaders) / rule.expectedHeaders.length;
    return Math.max(0, Math.round(
        configuredConfidence - ((1 - coverage) * MAX_HEADER_COVERAGE_CONFIDENCE_PENALTY),
    ));
}

export function findHeaderRowIndex(rows: BankStatementRowSnapshot[], rule: HeaderMatchRule): number {
    const scanRows = Math.min(rows.length, rule.scanRows ?? rows.length);

    for (let index = 0; index < scanRows; index++) {
        const row = rows[index];
        if (!matchesRequiredHeaders(row, rule.requiredHeaders)) continue;
        if (countHeaderMatches(row, rule.expectedHeaders) >= rule.minMatches) {
            return index;
        }
    }

    return -1;
}

function isRepeatedHeaderRow(row: BankStatementRowSnapshot, headerRule: HeaderMatchRule): boolean {
    return matchesRequiredHeaders(row, headerRule.requiredHeaders)
        && countHeaderMatches(row, headerRule.expectedHeaders) >= headerRule.minMatches;
}

function isFooterRow(row: BankStatementRowSnapshot, dataRowsRule: DataRowsRule | undefined): boolean {
    const hints = dataRowsRule?.footerStartHints || [];
    if (hints.length === 0) return false;

    return hints.some(hint => rowIncludesNormalizedText(row, hint));
}

export function selectDataRows(
    rows: BankStatementRowSnapshot[],
    headerRowIndex: number,
    headerRule: HeaderMatchRule,
    dataRowsRule: DataRowsRule | undefined,
): BankStatementRowSnapshot[] {
    const dataRows: BankStatementRowSnapshot[] = [];
    const skipBlankRows = dataRowsRule?.skipBlankRows !== false;
    const skipRepeatedHeader = dataRowsRule?.skipRepeatedHeader !== false;
    const skipContextRows = dataRowsRule?.skipContextRows !== false;

    for (let index = headerRowIndex + 1; index < rows.length; index++) {
        const row = rows[index];
        const isBlank = isEmptyDataRow(row);

        if (isBlank) {
            if (dataRowsRule?.stopAtFirstBlankAfterData && dataRows.length > 0) break;
            if (skipBlankRows) continue;
        }

        if (isFooterRow(row, dataRowsRule)) break;
        if (skipRepeatedHeader && isRepeatedHeaderRow(row, headerRule)) continue;
        if (skipContextRows && isContextRow(row)) continue;
        if (nonEmptyValues(row).length === 0) continue;

        dataRows.push(row);
    }

    return dataRows;
}

export function createDeclarativeBankStatementAdapter(
    packageDefinition: DeclarativeBankStatementAdapterPackage,
    options: { recommendedTemplateId?: string } = {},
): BankStatementAdapter {
    return {
        id: packageDefinition.id,
        name: packageDefinition.name,

        detect(snapshot: BankStatementSheetSnapshot): BankStatementAdapterMatch {
            const detectRule = packageDefinition.adapter.detect;
            const headerRowIndex = findHeaderRowIndex(snapshot.rows, detectRule.header);
            if (headerRowIndex < 0) return { matched: false, confidence: 0 };

            const rowsBeforeHeader = snapshot.rows.slice(0, headerRowIndex);
            const contextRows = [
                ...rowsBeforeHeader,
                ...snapshot.rows.slice(headerRowIndex + 1).filter(isContextRow),
            ];
            const hasContext = rowsIncludeAnyExact(contextRows, detectRule.contextHints)
                || rowsIncludeAnySubstring(rowsBeforeHeader, detectRule.titleHints);
            const configuredConfidence = hasContext
                ? detectRule.confidence.withContext
                : detectRule.confidence.withoutContext;
            const confidence = calculateHeaderMatchConfidence(
                snapshot.rows[headerRowIndex],
                detectRule.header,
                configuredConfidence,
            );

            return {
                matched: confidence > 0,
                confidence,
                reason: detectRule.reason,
            };
        },

        normalize(snapshot: BankStatementSheetSnapshot): NormalizedBankStatementSheet | null {
            const normalizeRule = packageDefinition.adapter.normalize;
            const headerRowIndex = findHeaderRowIndex(snapshot.rows, normalizeRule.header);
            if (headerRowIndex < 0) return null;

            const tableHeaders = buildTableHeaders(snapshot.rows[headerRowIndex]);
            const headers = buildHeadersFromTableHeaders(tableHeaders);
            const dataRows = selectDataRows(
                snapshot.rows,
                headerRowIndex,
                normalizeRule.header,
                normalizeRule.dataRows,
            );
            const contextRows = collectContextRows(
                snapshot.rows,
                headerRowIndex,
                normalizeRule.contextRows || {},
            );

            return {
                adapterId: packageDefinition.id,
                adapterName: packageDefinition.name,
                adapterPackageVersion: packageDefinition.packageVersion,
                recommendedTemplateId: options.recommendedTemplateId || packageDefinition.templates[0]?.id,
                confidence: this.detect(snapshot).confidence,
                headerRowIndex,
                headers,
                tableHeaders,
                contextRows,
                dataRows,
                warnings: normalizeRule.warnings || [],
            };
        },
    };
}
