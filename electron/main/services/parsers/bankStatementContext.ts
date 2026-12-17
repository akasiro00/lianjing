export interface BankStatementContextValues {
    account_name?: string;
    account?: string;
    card_number?: string;
    id_card?: string;
    bank_name?: string;
    open_org_name?: string;
}

const FIELD_LABELS: Record<keyof BankStatementContextValues, string> = {
    account_name: '户名',
    account: '账号',
    card_number: '卡号',
    id_card: '证件号码',
    bank_name: '银行名称',
    open_org_name: '开户机构名称',
};

const ID_CARD_PATTERN = /\b\d{17}[\dXx]\b/;
const LONG_NUMBER_PATTERN = /\b\d{8,32}\b/g;

function normalizeLabel(value: unknown): string {
    return String(value ?? '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '')
        .replace(/[：:\/\\\-_.()[\]（）【】]/g, '');
}

function toDisplayText(value: unknown): string {
    if (value === undefined || value === null) return '';
    if (value instanceof Date) return value.toISOString();
    if (typeof value !== 'object') return String(value).trim();

    const record = value as Record<string, any>;
    if (typeof record.text === 'string') return record.text.trim();
    if (Array.isArray(record.richText)) {
        return record.richText.map(part => typeof part?.text === 'string' ? part.text : '').join('').trim();
    }
    if (record.result !== undefined) return toDisplayText(record.result);
    return String(value).trim();
}

function hasValue(value: unknown): boolean {
    return toDisplayText(value).length > 0;
}

function assignValue(
    context: BankStatementContextValues,
    key: keyof BankStatementContextValues,
    value: unknown,
): void {
    if (context[key] || !hasValue(value)) return;
    context[key] = toDisplayText(value);
}

function labelEndsWith(label: string, aliases: string[]): boolean {
    return aliases.some(alias => {
        const normalizedAlias = normalizeLabel(alias);
        return label === normalizedAlias || label.endsWith(normalizedAlias);
    });
}

function isCounterpartyLabel(label: string): boolean {
    return ['对方', '对手', '交易对方', '收款方', '付款方'].some(keyword => label.includes(normalizeLabel(keyword)));
}

function applyLabelValue(
    context: BankStatementContextValues,
    labelText: string,
    value: unknown,
): void {
    const label = normalizeLabel(labelText);
    if (!label || isCounterpartyLabel(label)) return;

    if (label.includes('账号卡号') || label.includes('卡号账号')) {
        assignValue(context, 'account', value);
        assignValue(context, 'card_number', value);
        return;
    }

    if (labelEndsWith(label, ['户名', '账户名称', '账户户名', '客户名称', '姓名', '开户名称'])) {
        assignValue(context, 'account_name', value);
        return;
    }

    if (labelEndsWith(label, ['证件号码', '证件号', '身份证号', '身份证号码'])) {
        assignValue(context, 'id_card', value);
        return;
    }

    if (labelEndsWith(label, ['账号对应卡号', '交易卡号', '银行卡号', '借记卡号', '卡号'])) {
        assignValue(context, 'card_number', value);
        return;
    }

    if (labelEndsWith(label, ['借记卡主账户账号', '下挂账号', '主账号', '子账号', '账号', '账户'])) {
        assignValue(context, 'account', value);
        return;
    }

    if (labelEndsWith(label, ['开户机构名称', '开户机构', '开户网点', '开户行名称'])) {
        assignValue(context, 'open_org_name', value);
        return;
    }

    if (labelEndsWith(label, ['银行名称', '开户行', '所属银行', '账户银行'])) {
        assignValue(context, 'bank_name', value);
    }
}

function extractNameFromIdCardCell(text: string, idCard: string): string {
    const prefix = text.slice(0, text.indexOf(idCard));
    const match = prefix.match(/[\u4e00-\u9fa5·]{2,20}$/);
    return match ? match[0] : '';
}

function applyFreeTextContext(context: BankStatementContextValues, text: string): void {
    const idCard = text.match(ID_CARD_PATTERN)?.[0];
    if (idCard) {
        assignValue(context, 'id_card', idCard);
        assignValue(context, 'account_name', extractNameFromIdCardCell(text, idCard));
    }

    const linkedAccount = text.match(/(?:下挂账号|主账户账号|主账号|账号)[:：\s]*(\d{8,32})/)?.[1];
    if (linkedAccount) {
        assignValue(context, 'account', linkedAccount);
        return;
    }

    const longNumbers = Array.from(text.matchAll(LONG_NUMBER_PATTERN)).map(match => match[0]);
    const cardCandidate = longNumbers.find(value => value !== idCard && value.length >= 12 && value.length <= 23);
    if (cardCandidate) {
        assignValue(context, 'card_number', cardCandidate);
    }
}

export function extractBankContextValuesFromRowValues(values: unknown[]): BankStatementContextValues {
    const context: BankStatementContextValues = {};
    const cells = values.map(toDisplayText);

    for (let index = 0; index < cells.length; index++) {
        const text = cells[index];
        if (!text) continue;

        applyLabelValue(context, text, cells[index + 1]);
        applyFreeTextContext(context, text);
    }

    return context;
}

export function mergeBankContextValues(
    contexts: Array<BankStatementContextValues | undefined>,
): BankStatementContextValues {
    const merged: BankStatementContextValues = {};

    contexts.forEach(context => {
        if (!context) return;
        (Object.keys(FIELD_LABELS) as Array<keyof BankStatementContextValues>).forEach(key => {
            assignValue(merged, key, context[key]);
        });
    });

    return merged;
}

export function countBankContextValues(context: BankStatementContextValues | undefined): number {
    if (!context) return 0;
    return Object.values(context).filter(hasValue).length;
}

export function toContextDisplayRow(context: BankStatementContextValues): Record<string, string> {
    const row: Record<string, string> = {};
    (Object.keys(FIELD_LABELS) as Array<keyof BankStatementContextValues>).forEach(key => {
        if (hasValue(context[key])) {
            row[FIELD_LABELS[key]] = context[key]!;
        }
    });
    return row;
}

export function buildContextDisplayRows(rows: unknown[][]): Record<string, string>[] {
    return rows
        .map(row => toContextDisplayRow(extractBankContextValuesFromRowValues(row)))
        .filter(row => Object.keys(row).length > 0);
}
