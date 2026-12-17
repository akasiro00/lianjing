export type DataImportDebitCreditDirection = 'inflow' | 'outflow';

export interface DataImportDebitCreditMappingEntry {
    direction: DataImportDebitCreditDirection;
    order: number;
}

export type DataImportDebitCreditMappingValue =
    | DataImportDebitCreditDirection
    | DataImportDebitCreditMappingEntry;

export type DataImportDebitCreditMappings = Record<string, DataImportDebitCreditMappingValue>;

export const getDebitCreditMappingDirection = (
    value: DataImportDebitCreditMappingValue | undefined,
): DataImportDebitCreditDirection | undefined => (
    typeof value === 'string' ? value : value?.direction
);

export const getDebitCreditMappingOrder = (
    value: DataImportDebitCreditMappingValue | undefined,
    fallback: number,
): number => (
    typeof value === 'object' && Number.isInteger(value.order) && value.order > 0
        ? value.order
        : fallback
);

export const resolveDebitCreditMapping = (
    rawValue: unknown,
    mappings: DataImportDebitCreditMappings | undefined,
): DataImportDebitCreditDirection | undefined => {
    if (rawValue === undefined || rawValue === null || !mappings) return undefined;

    const normalizedValue = String(rawValue).trim();
    if (!normalizedValue) return undefined;

    for (const [sourceValue, value] of Object.entries(mappings)) {
        if (sourceValue.trim() === normalizedValue) {
            return getDebitCreditMappingDirection(value);
        }
    }
    return undefined;
};

export const toStandardDebitCreditFlag = (
    direction: DataImportDebitCreditDirection,
): '进' | '出' => direction === 'inflow' ? '进' : '出';

export const resolveDebitCreditMappingOverrides = (
    base: DataImportDebitCreditMappings | undefined,
    overrides: DataImportDebitCreditMappings | undefined,
): DataImportDebitCreditMappings => ({
    ...(overrides === undefined ? (base || {}) : overrides),
});
