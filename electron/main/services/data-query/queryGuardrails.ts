import { isSafeSqlIdentifier } from '../data-schema/sqlIdentifier';

export const SYSTEM_FIELDS = ['id', 'case_id', 'row_hash', 'extra_data', 'created_at', 'updated_at'];
export const NON_SEARCHABLE_SYSTEM_FIELDS = ['id', 'row_hash', 'extra_data', 'created_at', 'updated_at'];

export const DEFAULT_QUERY_PAGE_SIZE = 100;
export const MAX_QUERY_PAGE_SIZE = 100000;
export const DEFAULT_BANK_SUMMARY_PAGE_SIZE = 50;
export const MAX_BANK_SUMMARY_PAGE_SIZE = 1000;
export const MAX_GLOBAL_SEARCH_TERMS = 8;
export const MAX_SEARCH_TERM_LENGTH = 64;
export const MAX_LIKE_FALLBACK_FIELDS = 24;

export function normalizePositiveInt(value: unknown, fallback: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    const integer = Math.floor(parsed);
    return integer > 0 ? integer : fallback;
}

export function normalizePagination(
    page: unknown,
    pageSize: unknown,
    defaultPageSize: number,
    maxPageSize: number,
): { page: number; pageSize: number; offset: number } {
    const normalizedPage = normalizePositiveInt(page, 1);
    const requestedPageSize = normalizePositiveInt(pageSize, defaultPageSize);
    const normalizedPageSize = Math.min(requestedPageSize, maxPageSize);
    return {
        page: normalizedPage,
        pageSize: normalizedPageSize,
        offset: (normalizedPage - 1) * normalizedPageSize,
    };
}

export function parseSearchTerms(globalSearch?: string): string[] {
    return String(globalSearch || '')
        .trim()
        .split(/\s+/)
        .filter(term => term.length > 0)
        .slice(0, MAX_GLOBAL_SEARCH_TERMS)
        .map(term => term.slice(0, MAX_SEARCH_TERM_LENGTH));
}

export function createAllowedFieldSet(schemaFields: any[]): Set<string> {
    const allowed = new Set<string>(SYSTEM_FIELDS);
    (schemaFields || []).forEach(field => {
        const key = String(field?.key || field?.name || '');
        if (isSafeSqlIdentifier(key)) {
            allowed.add(key);
        }
    });
    return allowed;
}

export function isAllowedField(field: string, allowedFields: Set<string>): boolean {
    return isSafeSqlIdentifier(field) && allowedFields.has(field);
}

export function limitLikeFallbackFields<T>(fields: T[]): T[] {
    return fields.slice(0, MAX_LIKE_FALLBACK_FIELDS);
}
