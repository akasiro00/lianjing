import type { Knex } from 'knex';

import { getSchemaFields, getTableName } from '../data-schema/schemaFields';
import type {
    AnalysisPluginDataCapability,
    AnalysisPluginDataPage,
    AnalysisPluginDataQuery,
    AnalysisPluginHostCallContext,
} from './analysisPluginExecution';
import type { AnalysisPluginV1Selection } from './analysisPluginV1PackageRunner';

const BUILT_IN_FIELDS = ['id', 'row_hash', 'created_at', 'updated_at', 'extra_data'];

function assertNotAborted(context: AnalysisPluginHostCallContext): void {
    if (context.signal.aborted) {
        throw context.signal.reason instanceof Error
            ? context.signal.reason
            : new Error('[CANCELLED] case data query cancelled');
    }
}

interface OffsetCursor { kind: 'offset'; offset: number }
interface IdCursor { kind: 'id'; lastId: string | number; direction: 'asc' | 'desc' }
type CaseDataCursor = OffsetCursor | IdCursor;

function encodeCursor(cursor: CaseDataCursor): string {
    return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(cursor: string | null): CaseDataCursor | null {
    if (!cursor) return null;
    try {
        const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as Partial<CaseDataCursor> & { offset?: unknown };
        if (parsed.kind === 'id') {
            if (!['string', 'number'].includes(typeof parsed.lastId)
                || (typeof parsed.lastId === 'number' && !Number.isFinite(parsed.lastId))
                || (parsed.direction !== 'asc' && parsed.direction !== 'desc')) {
                throw new Error('invalid id cursor');
            }
            return parsed as IdCursor;
        }
        if ((parsed.kind === 'offset' || parsed.kind === undefined)
            && Number.isInteger(parsed.offset) && Number(parsed.offset) >= 0) {
            return { kind: 'offset', offset: Number(parsed.offset) };
        }
        throw new Error('invalid cursor');
    } catch (error) {
        throw new Error(`Invalid case data cursor: ${error instanceof Error ? error.message : String(error)}`);
    }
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
    const operators: Record<string, string> = { eq: '=', ne: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' };
    query.where(filter.field, operators[filter.op], filter.value);
}

export interface CaseDataSdkOptions {
    caseKnex: Knex;
    capabilities: Record<string, AnalysisPluginDataCapability>;
    selection: AnalysisPluginV1Selection;
    allowGlobal: boolean;
}

export function createCaseDataSdk(options: CaseDataSdkOptions): {
    queryPage: (
        request: AnalysisPluginDataQuery,
        context: AnalysisPluginHostCallContext,
    ) => Promise<AnalysisPluginDataPage>;
} {
    const profileIds = Array.from(new Set(options.selection.subjects
        .map(subject => Number(subject.id))
        .filter(id => Number.isSafeInteger(id) && id > 0)));
    const bankCards = Array.from(new Set(options.selection.bankCards.map(value => String(value || '').trim()).filter(Boolean)));
    const metadataByDataType = new Map<string, Promise<{
        tableName: string;
        configuredFields: Set<string>;
        availableFields: Set<string>;
    }>>();
    const getMetadata = (dataType: string) => {
        let pending = metadataByDataType.get(dataType);
        if (!pending) {
            pending = (async () => {
                const tableName = await getTableName(dataType);
                const schemaFields = await getSchemaFields(dataType);
                if (schemaFields.length === 0) throw new Error(`Data type is not configured: ${dataType}`);
                const configuredFields = new Set([...schemaFields.map(field => field.key), ...BUILT_IN_FIELDS]);
                const columnInfo = await options.caseKnex(tableName).columnInfo();
                return { tableName, configuredFields, availableFields: new Set(Object.keys(columnInfo)) };
            })().catch((error) => {
                metadataByDataType.delete(dataType);
                throw error;
            });
            metadataByDataType.set(dataType, pending);
        }
        return pending;
    };
    let profileLinksAvailable: Promise<boolean> | null = null;
    const hasProfileLinks = (): Promise<boolean> => {
        if (profileIds.length === 0) return Promise.resolve(false);
        if (!profileLinksAvailable) {
            profileLinksAvailable = options.caseKnex.schema.hasTable('profile_data_links');
        }
        return profileLinksAvailable;
    };

    return {
        queryPage: async (request, context) => {
            assertNotAborted(context);
            const capability = options.capabilities[request.dataType];
            if (!capability) throw new Error(`Unsupported case data type: ${request.dataType}`);
            const { tableName, configuredFields, availableFields } = await getMetadata(request.dataType);
            const missingConfiguredRequired = capability.requiredFields.find(field => !configuredFields.has(field));
            if (missingConfiguredRequired) {
                throw new Error(`Required field is not configured for ${request.dataType}: ${missingConfiguredRequired}`);
            }

            if (!availableFields.has('id')) throw new Error(`Data table has no cursor identity field: ${tableName}.id`);
            const missingRequired = capability.requiredFields.find(field => !availableFields.has(field));
            if (missingRequired) throw new Error(`Required ${request.dataType} field is unavailable: ${missingRequired}`);
            const queryFields = [
                ...(request.where || []).map(filter => filter.field),
                ...(request.sort || []).map(sort => sort.field),
            ];
            const unconfiguredQueryField = queryFields.find(field => !configuredFields.has(field));
            if (unconfiguredQueryField) {
                throw new Error(`${request.dataType} filter/sort field is not configured: ${unconfiguredQueryField}`);
            }
            const missingQueryField = queryFields.find(field => !availableFields.has(field));
            if (missingQueryField) throw new Error(`${request.dataType} filter/sort field is unavailable: ${missingQueryField}`);
            const optionalFields = new Set(capability.optionalFields);
            const missingSelected = request.fields.find(field => (
                configuredFields.has(field) && !availableFields.has(field) && !optionalFields.has(field)
            ));
            if (missingSelected) throw new Error(`${request.dataType} field is unavailable: ${missingSelected}`);
            const selectedFields = request.fields.filter(field => configuredFields.has(field) && availableFields.has(field));
            if (selectedFields.length === 0) throw new Error(`No requested ${request.dataType} fields are available`);

            const requestedSort = request.sort || [];
            const idOnlySort = requestedSort.length === 0
                || (requestedSort.length === 1 && requestedSort[0].field === 'id');
            const idDirection = requestedSort[0]?.field === 'id' ? requestedSort[0].direction : 'asc';
            const needsInternalId = idOnlySort && !selectedFields.includes('id');
            const querySelectFields = needsInternalId ? [...selectedFields, 'id'] : selectedFields;
            let query = options.caseKnex(tableName).select(querySelectFields);
            if (!options.allowGlobal) {
                const canUseProfileLinks = await hasProfileLinks();
                const identityFields = request.dataType === 'bank'
                    ? ['card_number', 'account'].filter(field => availableFields.has(field))
                    : [];
                query = query.where((builder) => {
                    let hasScope = false;
                    if (canUseProfileLinks) {
                        const linkedRows = options.caseKnex('profile_data_links')
                            .select('source_id')
                            .whereIn('profile_id', profileIds)
                            .andWhere('source_table', tableName);
                        builder.whereIn('id', linkedRows);
                        hasScope = true;
                    }
                    if (bankCards.length > 0 && identityFields.length > 0) {
                        identityFields.forEach((field, index) => {
                            const method = hasScope || index > 0 ? 'orWhereIn' : 'whereIn';
                            (builder as any)[method](field, bankCards);
                        });
                        hasScope = true;
                    }
                    if (!hasScope) builder.whereIn('id', []);
                });
            }
            (request.where || []).forEach(filter => applyFilter(query, filter));

            const sorted = new Set<string>();
            (request.sort || []).forEach((sort) => {
                query.orderBy(sort.field, sort.direction);
                sorted.add(sort.field);
            });
            if (!sorted.has('id')) query.orderBy('id', 'asc');

            const cursor = decodeCursor(request.cursor);
            if (idOnlySort && cursor?.kind === 'id') {
                if (cursor.direction !== idDirection) throw new Error('Case data cursor sort direction changed');
                query.where('id', idDirection === 'asc' ? '>' : '<', cursor.lastId);
            } else if (cursor?.kind === 'offset') {
                query.offset(cursor.offset);
            }
            const rows = await query.limit(request.limit + 1);
            assertNotAborted(context);
            const hasNextPage = rows.length > request.limit;
            const pageRows = rows.slice(0, request.limit) as Array<Record<string, string | number | boolean | null>>;
            const lastRow = pageRows[pageRows.length - 1];
            const lastId = lastRow?.id;
            if (hasNextPage && idOnlySort && !['string', 'number'].includes(typeof lastId)) {
                throw new Error('Case data row has no usable id cursor value');
            }
            return {
                rows: (needsInternalId
                    ? pageRows.map(({ id: _id, ...row }) => row)
                    : pageRows) as AnalysisPluginDataPage['rows'],
                nextCursor: hasNextPage && lastRow
                    ? idOnlySort
                        ? encodeCursor({ kind: 'id', lastId: lastId as string | number, direction: idDirection })
                        : encodeCursor({
                            kind: 'offset',
                            offset: (cursor?.kind === 'offset' ? cursor.offset : 0) + request.limit,
                        })
                    : null,
            };
        },
    };
}
