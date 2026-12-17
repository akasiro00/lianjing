import type { Knex } from 'knex';

import type {
    AnalysisPluginDataPage,
    AnalysisPluginDataCapability,
    AnalysisPluginDataQuery,
    AnalysisPluginHostCallContext,
} from './analysisPluginExecution';

const BANK_TABLE = 'bank_transactions';
const BANK_DATA_TYPE = 'bank';

export interface BankTransactionSdkScope {
    bankCards: string[];
    allowGlobal?: boolean;
}

function assertNotAborted(context: AnalysisPluginHostCallContext): void {
    if (context.signal.aborted) {
        throw context.signal.reason instanceof Error
            ? context.signal.reason
            : new Error('Bank transaction query cancelled');
    }
}

function normalizeScopeValues(values: string[]): string[] {
    return Array.from(new Set(values.map(value => String(value || '').trim()).filter(Boolean)));
}

function decodeCursor(cursor: string | null): number {
    if (!cursor) return 0;
    try {
        const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as { offset?: unknown };
        if (!Number.isInteger(parsed.offset) || Number(parsed.offset) < 0) {
            throw new Error('Invalid bank transaction cursor');
        }
        return Number(parsed.offset);
    } catch (error) {
        throw new Error(`Invalid bank transaction cursor: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function encodeCursor(offset: number): string {
    return Buffer.from(JSON.stringify({ offset }), 'utf8').toString('base64url');
}

function applyFilter(query: Knex.QueryBuilder, filter: NonNullable<AnalysisPluginDataQuery['where']>[number]): void {
    if (filter.op === 'in') {
        query.whereIn(filter.field, filter.value);
        return;
    }
    if (filter.op === 'contains') {
        query.where(filter.field, 'like', `%${filter.value}%`);
        return;
    }
    if (filter.op === 'between') {
        query.whereBetween(filter.field, filter.value);
        return;
    }
    const operatorMap: Record<string, string> = {
        eq: '=',
        ne: '<>',
        gt: '>',
        gte: '>=',
        lt: '<',
        lte: '<=',
    };
    query.where(filter.field, operatorMap[filter.op], filter.value);
}

export function createBankTransactionDataSdk(
    caseKnex: Knex,
    scope: BankTransactionSdkScope,
    capability: AnalysisPluginDataCapability,
): {
    queryPage: (
        request: AnalysisPluginDataQuery,
        context: AnalysisPluginHostCallContext,
    ) => Promise<AnalysisPluginDataPage>;
} {
    const selectedValues = normalizeScopeValues(scope.bankCards);
    if (selectedValues.length === 0 && !scope.allowGlobal) {
        throw new Error('At least one selected bank card/account is required');
    }

    return {
        queryPage: async (request, context) => {
            assertNotAborted(context);
            if (request.dataType !== BANK_DATA_TYPE) {
                throw new Error(`Unsupported bank transaction data type: ${request.dataType}`);
            }

            const columnInfo = await caseKnex(BANK_TABLE).columnInfo();
            const availableFields = new Set(Object.keys(columnInfo));
            const missingRequiredField = capability.requiredFields.find(field => !availableFields.has(field));
            if (missingRequiredField) {
                throw new Error(`Required bank transaction field is unavailable: ${missingRequiredField}`);
            }
            const queryFields = [
                ...(request.where || []).map(filter => filter.field),
                ...(request.sort || []).map(sort => sort.field),
            ];
            const unavailableQueryField = queryFields.find(field => !availableFields.has(field));
            if (unavailableQueryField) {
                throw new Error(`Bank transaction filter/sort field is unavailable: ${unavailableQueryField}`);
            }
            const optionalFields = new Set(capability.optionalFields);
            const unavailableSelectedField = request.fields.find(field => (
                !availableFields.has(field) && !optionalFields.has(field)
            ));
            if (unavailableSelectedField) {
                throw new Error(`Bank transaction field is unavailable: ${unavailableSelectedField}`);
            }
            const selectedFields = request.fields.filter(field => availableFields.has(field));
            if (selectedFields.length === 0) {
                throw new Error('No requested bank transaction fields are available');
            }

            let query = caseKnex(BANK_TABLE).select(selectedFields);
            if (selectedValues.length > 0) {
                const identityFields = ['card_number', 'account'].filter(field => availableFields.has(field));
                if (identityFields.length === 0) {
                    throw new Error('Bank transaction table has no card_number or account field');
                }
                query.where(builder => {
                    identityFields.forEach((field, index) => {
                        const method = index === 0 ? 'whereIn' : 'orWhereIn';
                        (builder as any)[method](field, selectedValues);
                    });
                });
            }
            (request.where || []).forEach(filter => applyFilter(query, filter));

            const sortFields = new Set<string>();
            (request.sort || []).forEach(sort => {
                query.orderBy(sort.field, sort.direction);
                sortFields.add(sort.field);
            });
            if (!sortFields.has('id')) {
                query.orderBy('id', 'asc');
            }

            const offset = decodeCursor(request.cursor);
            const rows = await query.offset(offset).limit(request.limit + 1);
            assertNotAborted(context);

            const hasNextPage = rows.length > request.limit;
            const pageRows = rows.slice(0, request.limit) as unknown as AnalysisPluginDataPage['rows'];
            return {
                rows: pageRows,
                nextCursor: hasNextPage ? encodeCursor(offset + request.limit) : null,
            };
        },
    };
}
