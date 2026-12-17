import type { DataImportMapping, DataImportRow } from '../../../../common/types';
import type {
    AnyDeclarativeBankStatementAdapterPackage,
    DeclarativeBankStatementAdapterPackage,
    DeclarativeFieldTemplateDefinition,
    WorkbookBankStatementAdapterPackage,
} from './declarativeTypes';
import type { NormalizedBankStatementSheet } from './types';

function hasValue(value: unknown): boolean {
    return value !== undefined && value !== null && String(value).trim() !== '';
}

export function normalizedRowsToObjects(
    normalized: NormalizedBankStatementSheet,
): DataImportRow[] {
    return normalized.dataRows.map(row => {
        const result: DataImportRow = {};
        Object.entries(normalized.tableHeaders).forEach(([columnIndex, header]) => {
            result[header] = row.values[Number(columnIndex)];
        });
        return result;
    });
}

export function buildImportMapping(
    template: DeclarativeFieldTemplateDefinition,
): DataImportMapping {
    const mapping: DataImportMapping = {};

    Object.entries(template.mappings).forEach(([sourceHeader, fieldKey]) => {
        const existing = mapping[fieldKey];
        if (!existing) {
            mapping[fieldKey] = sourceHeader;
        } else if (Array.isArray(existing)) {
            if (!existing.includes(sourceHeader)) existing.push(sourceHeader);
        } else if (existing !== sourceHeader) {
            mapping[fieldKey] = [existing, sourceHeader];
        }
    });

    return mapping;
}

export function buildContextCustomValues(
    contextRows: DataImportRow[],
    template: DeclarativeFieldTemplateDefinition,
): DataImportRow {
    const values: DataImportRow = {};

    contextRows.forEach(row => {
        Object.entries(row).forEach(([sourceLabel, value]) => {
            const fieldKey = template.mappings[sourceLabel];
            if (fieldKey && !hasValue(values[fieldKey]) && hasValue(value)) {
                values[fieldKey] = value;
            }
        });
    });

    Object.entries(template.defaults || {}).forEach(([fieldKey, value]) => {
        if (!hasValue(values[fieldKey]) && hasValue(value)) {
            values[fieldKey] = value;
        }
    });

    return values;
}

export function selectBestFieldTemplate(
    packageDefinition: DeclarativeBankStatementAdapterPackage,
    normalized: NormalizedBankStatementSheet,
): DeclarativeFieldTemplateDefinition {
    const sourceLabels = new Set(normalized.headers);
    normalized.contextRows.forEach(row => Object.keys(row).forEach(label => sourceLabels.add(label)));

    return [...packageDefinition.templates]
        .map((template, index) => ({
            template,
            index,
            matches: Object.keys(template.mappings).filter(label => sourceLabels.has(label)).length,
        }))
        .sort((left, right) => right.matches - left.matches || left.index - right.index)[0].template;
}

export function getUnknownTemplateFieldKeys(
    packageDefinition: Pick<AnyDeclarativeBankStatementAdapterPackage, 'templates'>,
    allowedFieldKeys: Set<string>,
): string[] {
    const unknown = new Set<string>();
    packageDefinition.templates.forEach(template => {
        Object.values(template.mappings).forEach(fieldKey => {
            if (!allowedFieldKeys.has(fieldKey)) unknown.add(fieldKey);
        });
        Object.keys(template.defaults || {}).forEach(fieldKey => {
            if (!allowedFieldKeys.has(fieldKey)) unknown.add(fieldKey);
        });
        (template.columnSplits || []).forEach(rule => {
            if (!allowedFieldKeys.has(rule.firstTargetField)) unknown.add(rule.firstTargetField);
            if (!allowedFieldKeys.has(rule.secondTargetField)) unknown.add(rule.secondTargetField);
        });
    });
    return [...unknown].sort();
}

export function getUncoveredReachableStandardFields(
    packageDefinition: WorkbookBankStatementAdapterPackage,
    allowedFieldKeys: Set<string>,
): string[] {
    const transactionDatasetId = packageDefinition.workbook.transactionDataset;
    const transactionDataset = packageDefinition.workbook.datasets.find(
        dataset => dataset.id === transactionDatasetId,
    );
    const transactionFields = new Set(Object.keys(transactionDataset?.fields || {}));
    const coveredFields = new Set<string>(Object.keys(packageDefinition.templates[0]?.defaults || {}));
    (packageDefinition.templates[0]?.columnSplits || []).forEach(rule => {
        coveredFields.add(rule.firstTargetField);
        coveredFields.add(rule.secondTargetField);
    });

    Object.entries(packageDefinition.templates[0]?.mappings || {}).forEach(([sourceField, targetField]) => {
        if (transactionFields.has(sourceField)) coveredFields.add(targetField);
    });
    (packageDefinition.workbook.enrichments || []).forEach(enrichment => {
        coveredFields.add(enrichment.targetField);
    });

    const reachableDatasets = new Set([transactionDatasetId]);
    let changed = true;
    while (changed) {
        changed = false;
        for (const relation of packageDefinition.workbook.relations || []) {
            if (reachableDatasets.has(relation.from.dataset)
                && !reachableDatasets.has(relation.to.dataset)) {
                reachableDatasets.add(relation.to.dataset);
                changed = true;
            }
        }
    }

    return packageDefinition.workbook.datasets.flatMap(dataset => {
        if (!reachableDatasets.has(dataset.id)) return [];
        return Object.keys(dataset.fields)
            .filter(field => allowedFieldKeys.has(field) && !coveredFields.has(field))
            .map(field => `${dataset.id}.${field}`);
    }).sort();
}

export function compareSemanticVersions(left: string, right: string): number {
    const parse = (value: string) => value.split('-', 1)[0].split('.').map(part => Number(part));
    const leftParts = parse(left);
    const rightParts = parse(right);
    for (let index = 0; index < 3; index++) {
        if (leftParts[index] !== rightParts[index]) return leftParts[index] - rightParts[index];
    }
    return 0;
}
