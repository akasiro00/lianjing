import type { DataImportMapping, DataImportRow } from '../../../../common/types';
import type { DataImportColumnSplit } from '../../../../common/importColumnSplit';
import type { DataImportDebitCreditMappings } from '../../../../common/importDebitCreditMapping';
import {
    calculateHeaderMatchConfidence,
    createDeclarativeBankStatementAdapter,
    findHeaderRowIndex,
    selectDataRows,
} from './declarativeAdapter';
import type {
    AnyDeclarativeBankStatementAdapterPackage,
    DeclarativeBankStatementAdapterPackage,
    DeclarativeFieldTemplateDefinition,
    WorkbookBankStatementAdapterPackage,
    WorkbookDatasetDefinition,
    WorkbookEnrichmentSource,
    WorkbookRelationDefinition,
    WorkbookRelationNormalizer,
    WorkbookValueValidator,
} from './declarativeTypes';
import { buildImportMapping, buildContextCustomValues, normalizedRowsToObjects } from './packageValidationUtils';
import { normalizeText, toDisplayText } from './adapterUtils';
import type { BankStatementSheetSnapshot } from './types';

export interface CompiledImportAdapterPlan {
    mode: 'single_sheet' | 'workbook';
    adapterId: string;
    adapterName: string;
    schemaVersion: 'import-adapter/v1' | 'import-adapter/v2';
    packageVersion: string;
    packageDefinition: AnyDeclarativeBankStatementAdapterPackage;
}

export interface WorkbookResolutionEvidence {
    sourceDataset: string;
    sourceField: string;
    sourceSheetName?: string;
    sourceRowNumber: number;
    relationIds: string[];
}

export interface WorkbookExecutionRecord {
    values: DataImportRow;
    sheetName?: string;
    rowNumber: number;
    evidence: Record<string, WorkbookResolutionEvidence>;
}

export interface WorkbookDatasetSummary {
    id: string;
    role: 'transaction' | 'lookup';
    sheetNames: string[];
    rowCount: number;
}

export interface WorkbookAdapterExecutionResult {
    matched: boolean;
    adapterId: string;
    adapterName: string;
    adapterPackageVersion: string;
    recommendedTemplateId?: string;
    confidence: number;
    matchReason?: string;
    headers: string[];
    contextRows: DataImportRow[];
    records: WorkbookExecutionRecord[];
    mapping: DataImportMapping;
    columnSplits: DataImportColumnSplit[];
    debitCreditMappings: DataImportDebitCreditMappings;
    customValues: DataImportRow;
    datasetSummaries: WorkbookDatasetSummary[];
    errors: string[];
    warnings: string[];
}

interface DatasetRecord {
    datasetId: string;
    sheetName?: string;
    rowNumber: number;
    values: DataImportRow;
    fieldRows: Record<string, number>;
}

interface DatasetMatch {
    snapshot: BankStatementSheetSnapshot;
    headerRowIndex: number;
    confidence: number;
    reason: string;
}

type RelationIndex = Map<string, Map<string, DatasetRecord[]>>;

const MAX_RELATION_INDEX_ENTRIES = 2_000_000;
const MAX_ENRICHMENT_SOURCE_EVALUATIONS = 2_000_000;

function isV2Package(
    packageDefinition: AnyDeclarativeBankStatementAdapterPackage,
): packageDefinition is WorkbookBankStatementAdapterPackage {
    return packageDefinition.schemaVersion === 'import-adapter/v2';
}

export function compileImportAdapterPackage(
    packageDefinition: AnyDeclarativeBankStatementAdapterPackage,
): CompiledImportAdapterPlan {
    return {
        mode: isV2Package(packageDefinition) ? 'workbook' : 'single_sheet',
        adapterId: packageDefinition.id,
        adapterName: packageDefinition.name,
        schemaVersion: packageDefinition.schemaVersion,
        packageVersion: packageDefinition.packageVersion,
        packageDefinition,
    };
}

function matchesSheetNameHint(sheetName: string | undefined, hints: string[] = []): boolean {
    const normalizedName = normalizeText(sheetName);
    return Boolean(normalizedName) && hints.some(hint => normalizedName.includes(normalizeText(hint)));
}

function matchDataset(
    dataset: WorkbookDatasetDefinition,
    snapshot: BankStatementSheetSnapshot,
): DatasetMatch | null {
    const headerRowIndex = findHeaderRowIndex(snapshot.rows, dataset.detect.header);
    if (headerRowIndex < 0) return null;
    const withContext = matchesSheetNameHint(snapshot.sheetName, dataset.detect.sheetNameHints);
    const configuredConfidence = withContext
        ? dataset.detect.confidence.withContext
        : dataset.detect.confidence.withoutContext;
    return {
        snapshot,
        headerRowIndex,
        confidence: calculateHeaderMatchConfidence(
            snapshot.rows[headerRowIndex],
            dataset.detect.header,
            configuredConfidence,
        ),
        reason: dataset.detect.reason,
    };
}

function selectDatasetMatches(
    dataset: WorkbookDatasetDefinition,
    snapshots: BankStatementSheetSnapshot[],
    preferredSheetName?: string,
): DatasetMatch[] {
    let matches = snapshots
        .map(snapshot => matchDataset(dataset, snapshot))
        .filter((match): match is DatasetMatch => Boolean(match))
        .sort((left, right) => (
            Number(right.snapshot.sheetName === preferredSheetName)
            - Number(left.snapshot.sheetName === preferredSheetName)
            || right.confidence - left.confidence
        ));
    if (dataset.role === 'transaction' && preferredSheetName && !dataset.allowMultiple) {
        matches = matches.filter(match => match.snapshot.sheetName === preferredSheetName);
    }
    return dataset.allowMultiple ? matches : matches.slice(0, 1);
}

export function detectWorkbookAdapterPackage(
    packageDefinition: WorkbookBankStatementAdapterPackage,
    snapshots: BankStatementSheetSnapshot[],
    preferredSheetName?: string,
): { matched: boolean; confidence: number; reason?: string } {
    let selected: DatasetMatch | undefined;
    for (const dataset of packageDefinition.workbook.datasets) {
        if (dataset.required === false && dataset.role !== 'transaction') continue;
        const match = selectDatasetMatches(dataset, snapshots, preferredSheetName)[0];
        if (!match) return { matched: false, confidence: 0 };
        if (dataset.id === packageDefinition.workbook.transactionDataset) selected = match;
    }
    return selected
        ? { matched: true, confidence: selected.confidence, reason: selected.reason }
        : { matched: false, confidence: 0 };
}

function findFieldColumnIndexes(
    dataset: WorkbookDatasetDefinition,
    headerRow: { values: unknown[] },
): Record<string, number> {
    const headerIndexes = new Map<string, number>();
    headerRow.values.forEach((value, index) => {
        const normalized = normalizeText(value);
        if (normalized && !headerIndexes.has(normalized)) headerIndexes.set(normalized, index);
    });
    const result: Record<string, number> = {};
    Object.entries(dataset.fields).forEach(([field, aliases]) => {
        for (const alias of aliases) {
            const index = headerIndexes.get(normalizeText(alias));
            if (index !== undefined) {
                result[field] = index;
                break;
            }
        }
    });
    return result;
}

function extractTableRecords(
    dataset: WorkbookDatasetDefinition,
    match: DatasetMatch,
): DatasetRecord[] {
    const headerRowIndex = findHeaderRowIndex(match.snapshot.rows, dataset.extract.header);
    if (headerRowIndex < 0) return [];
    const fieldIndexes = findFieldColumnIndexes(dataset, match.snapshot.rows[headerRowIndex]);
    return selectDataRows(
        match.snapshot.rows,
        headerRowIndex,
        dataset.extract.header,
        dataset.extract.dataRows,
    ).map(row => {
        const values: DataImportRow = {};
        const fieldRows: Record<string, number> = {};
        Object.entries(fieldIndexes).forEach(([field, index]) => {
            const value = row.values[index];
            if (toDisplayText(value)) {
                values[field] = value;
                fieldRows[field] = row.number;
            }
        });
        return {
            datasetId: dataset.id,
            sheetName: match.snapshot.sheetName,
            rowNumber: row.number,
            values,
            fieldRows,
        };
    }).filter(record => Object.keys(record.values).length > 0);
}

function extractKeyValueRecords(
    dataset: WorkbookDatasetDefinition,
    match: DatasetMatch,
): DatasetRecord[] {
    const values: DataImportRow = {};
    const fieldRows: Record<string, number> = {};
    const aliases = new Map<string, string>();
    Object.entries(dataset.fields).forEach(([field, fieldAliases]) => {
        fieldAliases.forEach(alias => aliases.set(normalizeText(alias), field));
    });

    for (const row of match.snapshot.rows) {
        for (let index = 0; index < row.values.length - 1; index++) {
            const field = aliases.get(normalizeText(row.values[index]));
            if (!field || toDisplayText(values[field])) continue;
            for (let valueIndex = index + 1; valueIndex < row.values.length; valueIndex++) {
                const value = row.values[valueIndex];
                if (!toDisplayText(value)) continue;
                values[field] = value;
                fieldRows[field] = row.number;
                break;
            }
        }
    }

    return Object.keys(values).length === 0 ? [] : [{
        datasetId: dataset.id,
        sheetName: match.snapshot.sheetName,
        rowNumber: Math.min(...Object.values(fieldRows)),
        values,
        fieldRows,
    }];
}

function extractDatasetRecords(
    dataset: WorkbookDatasetDefinition,
    matches: DatasetMatch[],
): DatasetRecord[] {
    return matches.flatMap(match => dataset.extract.kind === 'key_value'
        ? extractKeyValueRecords(dataset, match)
        : extractTableRecords(dataset, match));
}

function normalizeRelationValue(value: unknown, normalizer: WorkbookRelationNormalizer): string {
    const text = toDisplayText(value).trim();
    if (!text) return '';
    if (normalizer === 'text') return text.toLocaleLowerCase();
    const validator: WorkbookValueValidator = normalizer;
    if (!isValidValue(text, validator)) return '';
    return text.replace(/\s+/g, '').toUpperCase();
}

function isValidValue(value: unknown, validator: WorkbookValueValidator = 'non_empty'): boolean {
    const text = toDisplayText(value).trim();
    if (!text || ['-', '--', '/', 'null', 'n/a', '无', '未知'].includes(text.toLocaleLowerCase())) return false;
    const compact = text.replace(/\s+/g, '');
    if (validator === 'card_number') return /^\d{8,32}$/.test(compact);
    if (validator === 'account_number') return /^[0-9A-Za-z]{4,40}$/.test(compact);
    if (validator === 'id_card') return /^[0-9A-Za-z]{8,32}$/.test(compact);
    if (validator === 'phone') return /^(?:(?:\+?86)?1\d{10}|0\d{2,3}-?\d{7,8})$/.test(compact);
    return true;
}

function normalizeResolvedValue(
    value: unknown,
    validator: WorkbookValueValidator = 'non_empty',
): string {
    const text = toDisplayText(value).trim();
    if (validator === 'account_number' || validator === 'card_number' || validator === 'id_card' || validator === 'phone') {
        return text.replace(/\s+/g, '').toUpperCase();
    }
    return text.toLocaleLowerCase();
}

function buildRelationIndexes(
    relations: WorkbookRelationDefinition[],
    recordsByDataset: Map<string, DatasetRecord[]>,
): { indexes: RelationIndex; errors: string[] } {
    const indexes: RelationIndex = new Map();
    let entryCount = 0;

    for (const relation of relations) {
        const records = recordsByDataset.get(relation.to.dataset) || [];
        entryCount += records.length;
        if (entryCount > MAX_RELATION_INDEX_ENTRIES) {
            return {
                indexes,
                errors: [`关系索引记录数超过安全上限 ${MAX_RELATION_INDEX_ENTRIES}`],
            };
        }

        const index = new Map<string, DatasetRecord[]>();
        for (const record of records) {
            const key = normalizeRelationValue(record.values[relation.to.field], relation.normalizer);
            if (!key) continue;
            const candidates = index.get(key) || [];
            candidates.push(record);
            index.set(key, candidates);
        }
        indexes.set(relation.id, index);
    }

    return { indexes, errors: [] };
}

function resolveRelation(
    current: DatasetRecord,
    relation: WorkbookRelationDefinition,
    relationIndexes: RelationIndex,
): { record?: DatasetRecord; error?: string } {
    const key = normalizeRelationValue(current.values[relation.from.field], relation.normalizer);
    if (!key) return {};
    const candidates = relationIndexes.get(relation.id)?.get(key) || [];
    if (candidates.length === 0) return {};
    if (candidates.length > 1) {
        return {
            error: `第 ${current.rowNumber} 条候选流水：关系 ${relation.id} 对键“${key}”找到多个候选`,
        };
    }
    return { record: candidates[0] };
}

function executeV1Package(
    packageDefinition: DeclarativeBankStatementAdapterPackage,
    snapshots: BankStatementSheetSnapshot[],
    preferredSheetName?: string,
): WorkbookAdapterExecutionResult {
    const adapter = createDeclarativeBankStatementAdapter(packageDefinition);
    const ranked = snapshots
        .map(snapshot => ({ snapshot, match: adapter.detect(snapshot) }))
        .filter(item => item.match.matched)
        .sort((left, right) => (
            Number(right.snapshot.sheetName === preferredSheetName)
            - Number(left.snapshot.sheetName === preferredSheetName)
            || right.match.confidence - left.match.confidence
        ));
    const template = packageDefinition.templates[0];
    const emptyResult: WorkbookAdapterExecutionResult = {
        matched: false,
        adapterId: packageDefinition.id,
        adapterName: packageDefinition.name,
        adapterPackageVersion: packageDefinition.packageVersion,
        recommendedTemplateId: template?.id,
        confidence: 0,
        headers: [],
        contextRows: [],
        records: [],
        mapping: template ? buildImportMapping(template) : {},
        columnSplits: template?.columnSplits || [],
        debitCreditMappings: template?.debitCreditMappings || {},
        customValues: template?.defaults || {},
        datasetSummaries: [],
        errors: [],
        warnings: [],
    };
    if (ranked.length === 0) return emptyResult;
    const selected = ranked[0];
    const normalized = adapter.normalize(selected.snapshot);
    if (!normalized) return { ...emptyResult, matched: true, confidence: selected.match.confidence };
    const customValues = buildContextCustomValues(normalized.contextRows, template);
    return {
        ...emptyResult,
        matched: true,
        confidence: selected.match.confidence,
        matchReason: selected.match.reason,
        headers: normalized.headers,
        contextRows: normalized.contextRows,
        records: normalizedRowsToObjects(normalized).map((values, index) => ({
            values,
            sheetName: selected.snapshot.sheetName,
            rowNumber: normalized.dataRows[index]?.number || index + 1,
            evidence: {},
        })),
        customValues,
        columnSplits: template.columnSplits || [],
        debitCreditMappings: template.debitCreditMappings || {},
        datasetSummaries: [{
            id: 'transactions',
            role: 'transaction',
            sheetNames: [selected.snapshot.sheetName || ''],
            rowCount: normalized.dataRows.length,
        }],
        warnings: normalized.warnings,
    };
}

function executeV2Package(
    packageDefinition: WorkbookBankStatementAdapterPackage,
    snapshots: BankStatementSheetSnapshot[],
    preferredSheetName?: string,
): WorkbookAdapterExecutionResult {
    const errors: string[] = [];
    const matchMap = new Map<string, DatasetMatch[]>();
    const recordsByDataset = new Map<string, DatasetRecord[]>();

    for (const dataset of packageDefinition.workbook.datasets) {
        const matches = selectDatasetMatches(dataset, snapshots, preferredSheetName);
        matchMap.set(dataset.id, matches);
        const records = extractDatasetRecords(dataset, matches);
        recordsByDataset.set(dataset.id, records);
        if ((dataset.required !== false || dataset.role === 'transaction') && matches.length === 0) {
            errors.push(`未识别到必需数据集：${dataset.id}`);
        } else if ((dataset.required !== false || dataset.role === 'transaction') && records.length === 0) {
            errors.push(`数据集 ${dataset.id} 未提取到有效记录`);
        }
    }

    const transactionDataset = packageDefinition.workbook.transactionDataset;
    const transactionRecords = recordsByDataset.get(transactionDataset) || [];
    const transactionMatches = matchMap.get(transactionDataset) || [];
    const matched = transactionMatches.length > 0;
    const relations = packageDefinition.workbook.relations || [];
    const relationMap = new Map(relations.map(relation => [relation.id, relation]));
    const relationIndexResult = buildRelationIndexes(relations, recordsByDataset);
    errors.push(...relationIndexResult.errors);
    const records: WorkbookExecutionRecord[] = transactionRecords.map(record => ({
        values: { ...record.values },
        sheetName: record.sheetName,
        rowNumber: record.rowNumber,
        evidence: {},
    }));

    const enrichmentSourceCount = (packageDefinition.workbook.enrichments || [])
        .reduce((count, enrichment) => count + enrichment.sources.length, 0);
    const enrichmentEvaluationCount = transactionRecords.length * enrichmentSourceCount;
    if (enrichmentEvaluationCount > MAX_ENRICHMENT_SOURCE_EVALUATIONS) {
        errors.push(`字段补全运算量超过安全上限 ${MAX_ENRICHMENT_SOURCE_EVALUATIONS}`);
    }

    const canResolve = relationIndexResult.errors.length === 0
        && enrichmentEvaluationCount <= MAX_ENRICHMENT_SOURCE_EVALUATIONS;
    for (let index = 0; canResolve && index < transactionRecords.length; index++) {
        const transactionRecord = transactionRecords[index];
        const outputRecord = records[index];
        for (const enrichment of packageDefinition.workbook.enrichments || []) {
            let ambiguous = false;
            const candidates: Array<{
                value: unknown;
                record: DatasetRecord;
                relationIds: string[];
                validator: WorkbookValueValidator | undefined;
                source: WorkbookEnrichmentSource;
            }> = [];
            for (const source of enrichment.sources) {
                let current = transactionRecord;
                const relationIds: string[] = [];
                for (const relationId of source.via || []) {
                    const relation = relationMap.get(relationId)!;
                    const relationResult = resolveRelation(current, relation, relationIndexResult.indexes);
                    if (relationResult.error) {
                        errors.push(relationResult.error);
                        ambiguous = true;
                        break;
                    }
                    if (!relationResult.record) {
                        current = null as any;
                        break;
                    }
                    current = relationResult.record;
                    relationIds.push(relationId);
                }
                if (ambiguous) break;
                if (!current || current.datasetId !== source.dataset) continue;
                const value = current.values[source.field];
                if (!isValidValue(value, source.validator)) continue;
                candidates.push({ value, record: current, relationIds, validator: source.validator, source });
            }

            const distinctValues = new Set(candidates.map(candidate => (
                normalizeResolvedValue(candidate.value, candidate.validator)
            )));
            if (!ambiguous && distinctValues.size > 1) {
                errors.push(`第 ${transactionRecord.rowNumber} 条候选流水：字段 ${enrichment.targetField} 存在多个冲突值`);
                continue;
            }

            const selected = candidates[0];
            if (selected && !ambiguous) {
                outputRecord.values[enrichment.targetField] = selected.value;
                outputRecord.evidence[enrichment.targetField] = {
                    sourceDataset: selected.record.datasetId,
                    sourceField: selected.source.field,
                    sourceSheetName: selected.record.sheetName,
                    sourceRowNumber: selected.record.fieldRows[selected.source.field] || selected.record.rowNumber,
                    relationIds: selected.relationIds,
                };
            } else if (!ambiguous && enrichment.required) {
                errors.push(`第 ${transactionRecord.rowNumber} 条候选流水：无法唯一解析必填字段 ${enrichment.targetField}`);
            }
        }
    }

    const template: DeclarativeFieldTemplateDefinition = packageDefinition.templates[0];
    const mapping = buildImportMapping(template);
    for (const enrichment of packageDefinition.workbook.enrichments || []) {
        const existing = mapping[enrichment.targetField];
        mapping[enrichment.targetField] = Array.isArray(existing)
            ? [enrichment.targetField, ...existing.filter(item => item !== enrichment.targetField)]
            : existing && existing !== enrichment.targetField
                ? [enrichment.targetField, existing]
                : enrichment.targetField;
    }

    const headers = [...new Set(records.flatMap(record => Object.keys(record.values)))];
    return {
        matched,
        adapterId: packageDefinition.id,
        adapterName: packageDefinition.name,
        adapterPackageVersion: packageDefinition.packageVersion,
        recommendedTemplateId: template.id,
        confidence: transactionMatches[0]?.confidence || 0,
        matchReason: transactionMatches[0]?.reason,
        headers,
        contextRows: [],
        records,
        mapping,
        customValues: template.defaults || {},
        columnSplits: template.columnSplits || [],
        debitCreditMappings: template.debitCreditMappings || {},
        datasetSummaries: packageDefinition.workbook.datasets.map(dataset => ({
            id: dataset.id,
            role: dataset.role,
            sheetNames: (matchMap.get(dataset.id) || []).map(match => match.snapshot.sheetName || ''),
            rowCount: (recordsByDataset.get(dataset.id) || []).length,
        })),
        errors: [...new Set(errors)],
        warnings: [],
    };
}

export function executeWorkbookAdapterPackage(
    packageDefinition: AnyDeclarativeBankStatementAdapterPackage,
    snapshots: BankStatementSheetSnapshot[],
    preferredSheetName?: string,
): WorkbookAdapterExecutionResult {
    const plan = compileImportAdapterPackage(packageDefinition);
    return plan.mode === 'workbook'
        ? executeV2Package(packageDefinition as WorkbookBankStatementAdapterPackage, snapshots, preferredSheetName)
        : executeV1Package(packageDefinition as DeclarativeBankStatementAdapterPackage, snapshots, preferredSheetName);
}
