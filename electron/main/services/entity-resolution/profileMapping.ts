import { IProfile } from '../../types';
import * as logger from '../../utils/logger';

const arrayProfileFields = ['phones', 'addresses', 'accounts', 'tags', 'vehicles', 'passports', 'properties', 'companies'];

export function mapRowToProfile(row: any, rule: any, sensitiveFields: Set<string>): Partial<IProfile> | null {
    let hasRequired = false;
    const requiredFields = rule.required && Array.isArray(rule.required) ? rule.required : ['name', 'id_card'];

    for (const reqField of requiredFields) {
        const candidates = rule[reqField];
        if (candidates) {
            const val = resolveValue(row, candidates, sensitiveFields);
            if (val) {
                hasRequired = true;
                break;
            }
        }
    }

    if (!hasRequired) return null;

    const profile: Partial<IProfile> = {};

    for (const key of Object.keys(rule)) {
        if (key === 'required') continue;

        if (key === 'extra') {
            profile.extra_data = profile.extra_data || {};
            const extraMapping = rule[key];

            for (const extraKey of Object.keys(extraMapping)) {
                const candidates = extraMapping[extraKey];
                const extraValue = resolveValue(row, candidates, sensitiveFields);
                if (extraValue) {
                    (profile.extra_data as any)[extraKey] = extraValue;
                }
            }
            continue;
        }

        const candidateColumns = rule[key];
        if (!Array.isArray(candidateColumns)) continue;

        if (arrayProfileFields.includes(key)) {
            const values = resolveValues(row, candidateColumns, sensitiveFields);
            if (values.length > 0) {
                profile[key as keyof IProfile] = values as any;
            }
        } else {
            const value = resolveValue(row, candidateColumns, sensitiveFields);
            if (value) {
                profile[key as keyof IProfile] = value;
            }
        }
    }

    if (Object.keys(profile).length === 0) return null;

    return profile;
}

function resolveValue(row: any, candidates: any[], sensitiveFields: Set<string>): any {
    const values = resolveValues(row, candidates, sensitiveFields);
    return values.length > 0 ? values[0] : null;
}

function resolveValues(row: any, candidates: any[], sensitiveFields: Set<string>): any[] {
    if (!candidates || !Array.isArray(candidates)) return [];
    const results: any[] = [];

    for (const candidate of candidates) {
        let val: any = null;
        let colName = '';

        if (typeof candidate === 'string') {
            colName = candidate;
            val = row[colName];
        } else if (typeof candidate === 'object' && candidate.col) {
            colName = candidate.col;
            val = row[colName];
        }

        if (val) {
            if (typeof candidate === 'object' && candidate.regex) {
                try {
                    const regex = new RegExp(candidate.regex);
                    const match = String(val).match(regex);
                    if (match && match[1]) {
                        val = match[1];
                    } else {
                        val = null;
                    }
                } catch (e) {
                    logger.warn(`[EntityResolution] Invalid regex for ${colName}: ${candidate.regex}`);
                    val = null;
                }
            }

            if (val) {
                results.push(val);
            }
        }
    }

    return Array.from(new Set(results));
}
