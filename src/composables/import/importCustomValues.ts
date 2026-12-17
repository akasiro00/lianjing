import type {
    DataImportColumnSplit,
    DataImportCustomValues,
    DataImportMapping,
} from '../../../electron/common/types'

export interface ImportCustomValueGroup {
    mapping?: DataImportMapping;
    columnSplits?: DataImportColumnSplit[];
    customValues?: DataImportCustomValues;
    templateDefaults?: DataImportCustomValues;
    completionValues?: DataImportCustomValues;
}

export const hasNonEmptyValue = (value: unknown) => (
    value !== undefined
    && value !== null
    && String(value).trim() !== ''
)

export const resolveGroupCustomValues = (group: ImportCustomValueGroup): DataImportCustomValues => {
    const resolved: DataImportCustomValues = {
        ...(group.templateDefaults || {}),
        ...(group.completionValues || {}),
    }

    const customValues = group.customValues || {}
    const mapping = group.mapping || {}

    for (const [sysKey, mappedHeader] of Object.entries(mapping)) {
        if (Array.isArray(mappedHeader)) {
            for (const header of mappedHeader) {
                if (customValues[header] !== undefined) {
                    resolved[sysKey] = customValues[header]
                    break
                }
            }
            continue
        }

        if (customValues[mappedHeader] !== undefined) {
            resolved[sysKey] = customValues[mappedHeader]
        }
    }

    return resolved
}

export const hasResolvedFieldValue = (
    group: ImportCustomValueGroup,
    fieldKey: string,
) => hasNonEmptyValue(resolveGroupCustomValues(group)[fieldKey])

export const hasFieldInput = (
    group: ImportCustomValueGroup,
    fieldKey: string,
) => Boolean(group.mapping?.[fieldKey])
    || Boolean(group.columnSplits?.some(rule => (
        rule.firstTargetField === fieldKey || rule.secondTargetField === fieldKey
    )))
    || hasResolvedFieldValue(group, fieldKey)
