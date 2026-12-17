import type {
    AnalysisPluginDataPage,
    AnalysisPluginDataQuery,
    AnalysisPluginHostCallContext,
} from './analysisPluginExecution';

type FixtureRow = Record<string, unknown>;

function assertNotAborted(context: AnalysisPluginHostCallContext): void {
    if (context.signal.aborted) {
        throw context.signal.reason instanceof Error
            ? context.signal.reason
            : new Error('[CANCELLED] synthetic fixture query cancelled');
    }
}

function encodeCursor(offset: number): string {
    return Buffer.from(JSON.stringify({ offset }), 'utf8').toString('base64url');
}

function decodeCursor(cursor: string | null): number {
    if (!cursor) return 0;
    try {
        const value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as { offset?: unknown };
        if (!Number.isInteger(value.offset) || Number(value.offset) < 0) throw new Error('offset is invalid');
        return Number(value.offset);
    } catch (error) {
        throw new Error(`Invalid synthetic data cursor: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function compare(left: unknown, right: unknown): number {
    if (typeof left === 'number' && typeof right === 'number') return left - right;
    return String(left ?? '').localeCompare(String(right ?? ''), 'zh-CN');
}

function matchesFilter(row: FixtureRow, filter: NonNullable<AnalysisPluginDataQuery['where']>[number]): boolean {
    const value = row[filter.field];
    if (filter.op === 'in') return filter.value.some(candidate => Object.is(candidate, value));
    if (filter.op === 'contains') return String(value ?? '').includes(filter.value);
    if (filter.op === 'between') {
        return compare(value, filter.value[0]) >= 0 && compare(value, filter.value[1]) <= 0;
    }
    const comparison = compare(value, filter.value);
    if (filter.op === 'eq') return comparison === 0;
    if (filter.op === 'ne') return comparison !== 0;
    if (filter.op === 'gt') return comparison > 0;
    if (filter.op === 'gte') return comparison >= 0;
    if (filter.op === 'lt') return comparison < 0;
    return comparison <= 0;
}

function projectRow(row: FixtureRow, fields: string[]): Record<string, any> {
    const projected: Record<string, any> = {};
    fields.forEach((field) => {
        if (Object.prototype.hasOwnProperty.call(row, field)) projected[field] = row[field];
    });
    return projected;
}

export function createSyntheticFixtureDataSdk(fixtures: Record<string, FixtureRow[]>): {
    queryPage: (
        request: AnalysisPluginDataQuery,
        context: AnalysisPluginHostCallContext,
    ) => Promise<AnalysisPluginDataPage>;
} {
    const fixtureSnapshot = Object.fromEntries(Object.entries(fixtures).map(([dataType, rows]) => [
        dataType,
        rows.map(row => ({ ...row })),
    ]));

    return {
        queryPage: async (request, context) => {
            assertNotAborted(context);
            let rows = [...(fixtureSnapshot[request.dataType] || [])];
            (request.where || []).forEach((filter) => {
                rows = rows.filter(row => matchesFilter(row, filter));
            });
            const sort = request.sort || [];
            if (sort.length > 0) {
                rows.sort((left, right) => {
                    for (const item of sort) {
                        const result = compare(left[item.field], right[item.field]);
                        if (result !== 0) return item.direction === 'desc' ? -result : result;
                    }
                    return 0;
                });
            }

            const offset = decodeCursor(request.cursor);
            const pageRows = rows.slice(offset, offset + request.limit).map(row => projectRow(row, request.fields));
            const nextOffset = offset + pageRows.length;
            assertNotAborted(context);
            return {
                rows: pageRows,
                nextCursor: nextOffset < rows.length ? encodeCursor(nextOffset) : null,
            };
        },
    };
}
