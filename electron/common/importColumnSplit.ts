export type DataImportColumnSplitMode =
    | 'digits'
    | 'chinese_boundary'
    | 'delimiter'
    | 'fixed_length';

export interface DataImportColumnSplit {
    sourceHeader: string;
    mode: DataImportColumnSplitMode;
    firstTargetField: string;
    secondTargetField: string;
    delimiter?: string;
    length?: number;
    fixedSide?: 'left' | 'right';
}

const toText = (value: unknown): string => String(value ?? '').trim();

function removeMatch(text: string, start: number, length: number): string {
    return `${text.slice(0, start)} ${text.slice(start + length)}`
        .replace(/\s+/g, ' ')
        .trim();
}

export function splitColumnValue(
    value: unknown,
    rule: DataImportColumnSplit,
): [string, string] {
    const text = toText(value);
    if (!text) return ['', ''];

    if (rule.mode === 'digits') {
        const match = /\d+/.exec(text);
        return match
            ? [match[0], removeMatch(text, match.index, match[0].length)]
            : ['', text];
    }

    if (rule.mode === 'chinese_boundary') {
        const match = /[\u3400-\u9fff]/u.exec(text);
        return match
            ? [text.slice(0, match.index).trim(), text.slice(match.index).trim()]
            : [text, ''];
    }

    if (rule.mode === 'delimiter') {
        const delimiter = String(rule.delimiter ?? '');
        const index = delimiter ? text.indexOf(delimiter) : -1;
        return index >= 0
            ? [text.slice(0, index).trim(), text.slice(index + delimiter.length).trim()]
            : [text, ''];
    }

    const characters = Array.from(text);
    const length = Math.max(0, Math.min(characters.length, Number(rule.length) || 0));
    if (rule.fixedSide === 'right') {
        const boundary = characters.length - length;
        return [characters.slice(0, boundary).join('').trim(), characters.slice(boundary).join('').trim()];
    }
    return [characters.slice(0, length).join('').trim(), characters.slice(length).join('').trim()];
}

export function applyColumnSplitsToRow<T extends Record<string, any>>(
    row: T,
    rules: DataImportColumnSplit[] | undefined,
): T & Record<string, any> {
    if (!Array.isArray(rules) || rules.length === 0) return { ...row };

    const transformed: Record<string, any> = { ...row };
    rules.forEach(rule => {
        if (!rule?.sourceHeader || !rule.firstTargetField || !rule.secondTargetField) return;
        if (!Object.prototype.hasOwnProperty.call(row, rule.sourceHeader)) return;
        const [first, second] = splitColumnValue(row[rule.sourceHeader], rule);
        transformed[rule.firstTargetField] = first;
        transformed[rule.secondTargetField] = second;
    });
    return transformed as T & Record<string, any>;
}

export function resolveColumnSplitOverrides(
    base: DataImportColumnSplit[] | undefined,
    overrides: DataImportColumnSplit[] | undefined,
): DataImportColumnSplit[] {
    return [...(overrides === undefined ? (base || []) : overrides)];
}

export function resolveColumnSplitsForHeaders(
    rules: DataImportColumnSplit[] | undefined,
    headers: string[],
): DataImportColumnSplit[] {
    const normalize = (value: string) => value.trim().toLowerCase();
    return (rules || []).flatMap(rule => {
        const matchedHeader = headers.find(header => (
            header === rule.sourceHeader || normalize(header) === normalize(rule.sourceHeader)
        ));
        return matchedHeader ? [{ ...rule, sourceHeader: matchedHeader }] : [];
    });
}
