/**
 * @file TransactionTypeCleaner.ts
 * @description 借贷标志清洗：把银行借贷标志标准化为"进"或"出"
 * @author xq
 * @date 2025-01-16 12:35:00
 */
import { resolveTransactionDirection } from '../../../common/transactionDirection';

// 借贷列里偶尔出现的业务词，统一判定函数不收录（它们在摘要里出现时不一定代表方向），只在借贷列中补充识别
const EXTRA_IN = ['工资', '奖金', '退款', '利息', '结息', '红利'];
const EXTRA_OUT = ['扣款', '扣费', '手续费', '年费'];

export default class TransactionTypeCleaner {
    /**
     * 只按借贷标志本身判定，判定规则与 electron/common/transactionDirection.ts 一致（多字词优先）。
     * 无法识别时返回原始值，由调用方结合金额符号推断（见 BankTransactionStrategy）。
     */
    static clean(value: any): string {
        if (value === undefined || value === null) return '';
        const v = String(value).trim();
        if (!v) return '';

        const direction = resolveTransactionDirection(v);
        if (direction === 'in') return '进';
        if (direction === 'out') return '出';

        const isIn = EXTRA_IN.some(token => v.includes(token));
        const isOut = EXTRA_OUT.some(token => v.includes(token));
        if (isIn && !isOut) return '进';
        if (isOut && !isIn) return '出';

        return v;
    }
}
