import type { Knex } from 'knex';

import type { AnalysisPluginV1Selection } from './analysisPluginV1PackageRunner';

function quoteIdentifier(value: string): string {
    return `"${value.replace(/"/g, '""')}"`;
}

function normalizedBankCardExpression(availableFields: Set<string>): string {
    const fields = ['card_number', 'account'].filter(field => availableFields.has(field));
    if (fields.length === 0) return "''";
    const candidates = fields.map(
        field => `NULLIF(TRIM(CAST(${quoteIdentifier(field)} AS TEXT)), '')`,
    );
    return `COALESCE(${candidates.join(', ')}, '')`;
}

export function resolveSystemBankSelectionValues(selection: AnalysisPluginV1Selection): {
    bankCards: string[];
    profileIds: number[];
} {
    return {
        bankCards: Array.from(new Set(selection.bankCards
            .map(value => String(value || '').trim())
            .filter(Boolean))),
        profileIds: Array.from(new Set(selection.subjects
            .map(subject => Number(subject.id))
            .filter(id => Number.isSafeInteger(id) && id > 0))),
    };
}

export function applySystemBankSelectionScope(
    query: Knex.QueryBuilder,
    caseKnex: Knex,
    selection: AnalysisPluginV1Selection,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
): void {
    const { bankCards, profileIds } = resolveSystemBankSelectionValues(selection);

    query.where((builder) => {
        let hasCondition = false;
        if (bankCards.length > 0 && (availableFields.has('card_number') || availableFields.has('account'))) {
            const placeholders = bankCards.map(() => '?').join(', ');
            builder.whereRaw(`${normalizedBankCardExpression(availableFields)} IN (${placeholders})`, bankCards);
            hasCondition = true;
        }
        if (hasProfileLinks && profileIds.length > 0) {
            const linkedRows = caseKnex('profile_data_links')
                .select('source_id')
                .where('source_table', 'bank_transactions')
                .whereIn('profile_id', profileIds);
            if (hasCondition) builder.orWhereIn('id', linkedRows);
            else builder.whereIn('id', linkedRows);
            hasCondition = true;
        }
        if (!hasCondition) builder.whereRaw('1 = 0');
    });
}

export function buildSystemBankSelectionQueries(
    caseKnex: Knex,
    tableName: string,
    selection: AnalysisPluginV1Selection,
    availableFields: Set<string>,
    hasProfileLinks: boolean,
    disjoint = false,
): Knex.QueryBuilder[] {
    const { bankCards, profileIds } = resolveSystemBankSelectionValues(selection);
    const queries: Knex.QueryBuilder[] = [];
    const hasCardField = availableFields.has('card_number');
    const hasAccountField = availableFields.has('account');
    if (hasCardField && bankCards.length > 0) {
        queries.push(caseKnex(tableName).whereIn('card_number', bankCards));
    }
    if (hasAccountField && bankCards.length > 0) {
        const accountQuery = caseKnex(tableName).whereIn('account', bankCards);
        if (disjoint && hasCardField) {
            accountQuery.andWhere(builder => builder
                .whereNull('card_number')
                .orWhereNotIn('card_number', bankCards));
        }
        queries.push(accountQuery);
    }
    if (hasProfileLinks && profileIds.length > 0) {
        const profileQuery = caseKnex(tableName).whereIn('id', caseKnex('profile_data_links')
            .select('source_id')
            .where('source_table', tableName)
            .whereIn('profile_id', profileIds));
        if (disjoint && bankCards.length > 0) {
            if (hasCardField) {
                profileQuery.andWhere(builder => builder
                    .whereNull('card_number')
                    .orWhereNotIn('card_number', bankCards));
            }
            if (hasAccountField) {
                profileQuery.andWhere(builder => builder
                    .whereNull('account')
                    .orWhereNotIn('account', bankCards));
            }
        }
        queries.push(profileQuery);
    }
    if (queries.length === 0) queries.push(caseKnex(tableName).whereRaw('1 = 0'));
    return queries;
}
