/**
 * @file sensitiveMask.ts
 * @description 证件号、卡号、手机号、姓名的统一脱敏规则（审查报告 M-13），日志、导出、界面共用。
 *
 * 规则：证件号、卡号/账号保留前 4 位和后 4 位；手机号保留前 3 位和后 4 位；姓名保留姓。
 */

const DIGIT_BOUNDARY_START = '(?<![0-9A-Za-z])';
const DIGIT_BOUNDARY_END = '(?![0-9A-Za-z])';
// 18 位身份证（末位可为 X）、12~21 位卡号/账号、11 位手机号；前后不能紧挨字母数字，避免误伤哈希、UUID
const ID_CARD_PATTERN = new RegExp(`${DIGIT_BOUNDARY_START}(\\d{4})\\d{10}(\\d{3}[\\dXx])${DIGIT_BOUNDARY_END}`, 'g');
const ACCOUNT_PATTERN = new RegExp(`${DIGIT_BOUNDARY_START}(\\d{4})\\d{4,13}(\\d{4})${DIGIT_BOUNDARY_END}`, 'g');
const PHONE_PATTERN = new RegExp(`${DIGIT_BOUNDARY_START}(1[3-9]\\d)\\d{4}(\\d{4})${DIGIT_BOUNDARY_END}`, 'g');

/** 自由文本里的证件号、卡号、手机号只保留首尾几位（日志、摘要） */
export function maskSensitiveText(text: string): string {
    return text
        .replace(ID_CARD_PATTERN, '$1**********$2')
        .replace(ACCOUNT_PATTERN, (_match, head: string, tail: string) => `${head}****${tail}`)
        .replace(PHONE_PATTERN, '$1****$2');
}

function maskMiddle(value: string, head: number, tail: number): string {
    if (value.length <= head + tail) return value.length > 2 ? `${value[0]}${'*'.repeat(value.length - 2)}${value[value.length - 1]}` : value;
    return `${value.slice(0, head)}${'*'.repeat(Math.min(10, value.length - head - tail))}${value.slice(-tail)}`;
}

export function maskIdCard(value: unknown): string {
    const text = String(value ?? '').trim();
    return text ? maskMiddle(text, 4, 4) : '';
}

export function maskCardNumber(value: unknown): string {
    const text = String(value ?? '').trim();
    return text ? maskMiddle(text, 4, 4) : '';
}

export function maskPhone(value: unknown): string {
    const text = String(value ?? '').trim();
    return text ? maskMiddle(text, 3, 4) : '';
}

/** 姓名保留姓：张三 → 张*，欧阳娜娜 → 欧*** ；单位名称（含"公司""银行"等）不脱敏 */
export function maskPersonName(value: unknown): string {
    const text = String(value ?? '').trim();
    if (!text || text.length < 2) return text;
    if (/公司|银行|中心|集团|有限|合作社|商行|医院|学校|政府|局|厂|店|部$/.test(text)) return text;
    return `${text[0]}${'*'.repeat(text.length - 1)}`;
}

type Masker = (value: unknown) => string;

/** 字段 key → 脱敏方式。按 DataConfig 的字段 key 命名，对手方字段同样处理 */
const FIELD_MASKERS: Record<string, Masker> = {
    id_card: maskIdCard,
    opponent_id_card: maskIdCard,
    card_number: maskCardNumber,
    account: maskCardNumber,
    sub_account: maskCardNumber,
    opponent_card_number: maskCardNumber,
    opponent_account: maskCardNumber,
    phone: maskPhone,
    opponent_phone: maskPhone,
    other_phone: maskPhone,
    account_name: maskPersonName,
    opponent_name: maskPersonName,
    name: maskPersonName,
};

export function isSensitiveField(key: string): boolean {
    return Object.prototype.hasOwnProperty.call(FIELD_MASKERS, key);
}

/** 按字段脱敏一个值；不在名单里的字段、摘要备注等自由文本按 maskSensitiveText 处理号码 */
export function maskFieldValue(key: string, value: unknown): unknown {
    if (value === null || value === undefined || value === '') return value;
    const masker = FIELD_MASKERS[key];
    if (masker) return masker(value);
    return typeof value === 'string' ? maskSensitiveText(value) : value;
}

/** 返回脱敏后的新对象，不修改原行 */
export function maskRow<T extends Record<string, unknown>>(row: T): T {
    const masked: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row)) masked[key] = maskFieldValue(key, value);
    return masked as T;
}
