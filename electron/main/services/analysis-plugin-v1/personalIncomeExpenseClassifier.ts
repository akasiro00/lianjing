import { transactionDirectionOrDefault } from '../../../common/transactionDirection';

export const PERSONAL_INCOME_EXPENSE_CATEGORIES = [
    '工资类',
    '投资类',
    '贷款类',
    '现金类',
    '车房买卖类',
    '公司类',
    '个人类',
    '日常消费类',
    '其他类',
] as const;

export type PersonalIncomeExpenseCategory = typeof PERSONAL_INCOME_EXPENSE_CATEGORIES[number];

function text(value: unknown): string {
    return value === null || value === undefined ? '' : String(value).trim();
}

function searchableText(row: Record<string, unknown>): string {
    return [
        row.summary,
        row.remark,
        row.transaction_type,
        row.opponent_name,
        row.opponent_account,
        row.opponent_bank,
        row.merchant,
        row.subject_name,
        row.trading_outlet,
        row.channel,
    ].map(text).filter(Boolean).join(' ').toLowerCase();
}

function isLikelyPersonalCounterparty(value: unknown): boolean {
    const name = text(value).replace(/[\s()（）]/g, '');
    if (!name || /银行|公司|有限|集团|企业|商行|商店|超市|酒店|餐饮|医院|药店|学校|学院|政府|财政|税务|保险|基金|证券|支付|科技|工程|中心|厂|合作社|委员会|事务所/.test(name)) {
        return false;
    }
    return /^[\u3400-\u9fff·*xX某]{2,8}$/.test(name)
        || /^[a-z]+(?:[ .'-][a-z]+){1,4}$/i.test(name);
}

export function classifyPersonalIncomeExpense(
    row: Record<string, unknown>,
): PersonalIncomeExpenseCategory {
    const value = searchableText(row);
    if (/工资|薪资|薪酬|薪金|奖金|绩效|津贴|补贴|代发|劳务报酬|劳务费|salary|payroll/.test(value)) return '工资类';
    if (/贷款|借款|还款|放款|转贷|续贷|按揭|房贷|车贷|消费贷|现金贷|信贷|借贷|归还本金|偿还本金/.test(value)) return '贷款类';
    if (/投资|理财|基金|证券|股票|股权|分红|红利|信托|期货|债券|保险|保费|年金|定期存款|利息收入|investment/.test(value)) return '投资类';
    if (/现金|取现|提现|存现|现钞|atm|cash|柜面取款|现金存入|现金支取/.test(value)) return '现金类';
    if (/购房|买房|售房|卖房|房款|房产|不动产|购车|买车|售车|卖车|车款|二手车/.test(value)) return '车房买卖类';
    if (/消费|购物|餐饮|外卖|饭店|酒店|超市|商场|便利店|加油|停车|水费|电费|燃气|话费|通讯|快递|物业|医疗|医院|药店|学费|教育|旅游|出行|打车|滴滴|美团|网联|快捷支付|扫码支付|网络支付|协议付款|pos消费/.test(value)) {
        return '日常消费类';
    }
    if (/公司|有限公司|集团|企业|商贸|科技|工程|事务所|合作社|经营部|厂|货款|进货|采购|经营款|对公|公对公/.test(value)) return '公司类';
    if (/个人转账|亲友|朋友|家人/.test(value) || isLikelyPersonalCounterparty(row.opponent_name)) return '个人类';
    return '其他类';
}

export function personalIncomeExpenseDirection(row: Record<string, unknown>): 'in' | 'out' {
    return transactionDirectionOrDefault(row.debit_credit_flag || row.transaction_type, row.amount);
}

export function personalIncomeExpenseAmount(value: unknown): number {
    const parsed = Number(String(value ?? '').replace(/,/g, ''));
    return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
}

export function personalIncomeExpenseYear(value: unknown): string {
    return text(value).match(/(?:^|\D)((?:19|20)\d{2})(?:\D|$)/)?.[1] || '未知';
}
