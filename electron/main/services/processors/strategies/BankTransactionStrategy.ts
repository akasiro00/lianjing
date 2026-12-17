/**
 * @file BankTransactionStrategy.ts
 * @description 银行流水策略：自动推断借贷标识，并标准化为"进"/"出"
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { CleaningStrategy } from './CleaningStrategy';
import TransactionTypeCleaner from '../../cleaners/TransactionTypeCleaner';
import { parseSignedAmount } from '../../../../common/transactionDirection';

export class BankTransactionStrategy implements CleaningStrategy {
    strategyType: 'extraction' | 'cleaning' = 'extraction';

    canHandle(fieldKey: string, fieldConfig: any, row: any, mapping: any): boolean {
        // 仅处理借贷标识字段
        return fieldKey === 'debit_credit_flag';
    }

    clean(value: any, fieldKey: string, fieldConfig: any, row: any, mapping: any): any {
        // 1. 尝试提取值 (如果尚未提取)
        let extractedValue = value;

        if (extractedValue === undefined || extractedValue === null || String(extractedValue).trim() === '') {
            // 尝试从映射中提取
            if (mapping && mapping[fieldKey]) {
                const col = mapping[fieldKey];
                if (Array.isArray(col)) {
                    for (const c of col) {
                        if (row[c] !== undefined && row[c] !== null && String(row[c]).trim() !== '') {
                            extractedValue = row[c];
                            break;
                        }
                    }
                } else {
                    extractedValue = row[col];
                }
            }
        }

        // 2. 如果已有值，尝试标准化；借贷标志无法识别（如 "1"/"0" 这类自定义代码）时按金额符号推断
        if (extractedValue !== undefined && extractedValue !== null && String(extractedValue).trim() !== '') {
            const normalized = TransactionTypeCleaner.clean(extractedValue);
            if (normalized === '进' || normalized === '出') return normalized;
            const amount = parseSignedAmount(this.findAmountValue(row, mapping));
            if (amount < 0) return '出';
            if (amount > 0) return '进';
            // 金额为零或不可解析时保留原文，不猜测方向
            return normalized;
        }

        // 3. 如果无值，尝试从 amount 推断
        const amountVal = this.findAmountValue(row, mapping);

        if (amountVal !== undefined && amountVal !== null && String(amountVal).trim() !== '') {
            // 与 CurrencyCleaner 口径一致：支持千分位、尾随负号（"1,234.56-"）和括号负数
            const amount = parseSignedAmount(amountVal);

            if (!isNaN(amount)) {
                if (amount > 0) return '进';
                if (amount < 0) return '出';

                // amount === 0，尝试从摘要、备注、交易类型推断
                if (amount === 0) {
                    const textFields = ['summary', 'remark', 'transaction_type'];
                    let combinedText = '';

                    for (const field of textFields) {
                        // 获取映射的列名
                        if (mapping && mapping[field]) {
                            const col = mapping[field];
                            if (Array.isArray(col)) {
                                for (const c of col) {
                                    if (row[c]) combinedText += String(row[c]) + ' ';
                                }
                            } else if (row[col]) {
                                combinedText += String(row[col]) + ' ';
                            }
                        }
                        // 同时也检查原始字段名 (防守性)
                        if (row[field]) combinedText += String(row[field]) + ' ';
                    }

                    // 使用 TransactionTypeCleaner 的逻辑进行匹配
                    // 进: 利息, 退款, 收入...
                    if (/^(贷|进|收|存|转入|工资|奖金|退款|利息|结息|红利)/i.test(combinedText) || /(利息|结息|退款|收入)/.test(combinedText)) {
                        return '进';
                    }
                    // 出: 费, 税, 扣, 支...
                    if (/^(借|出|支|取|转出|消费|扣|支付|费|税)/i.test(combinedText) || /(手续费|年费|管理费|工本费|税费|扣款|支出)/.test(combinedText)) {
                        return '出';
                    }

                    // 0元通常是银行内部记账，暂定为 '出' (Debit)
                    return '出';
                }
            }
        }

        return extractedValue; // 无法推断，返回原值 (undefined/null)
    }

    private findAmountValue(row: any, mapping: any): any {
        // 尝试从映射中查找 amount 对应的列
        if (mapping && mapping['amount']) {
            const amountCol = mapping['amount'];
            if (Array.isArray(amountCol)) {
                for (const col of amountCol) {
                    if (row[col] !== undefined) return row[col];
                }
            } else if (row[amountCol] !== undefined) {
                return row[amountCol];
            }
        }

        // 如果映射中没找到，尝试直接查找 'amount' (可能未映射但存在于对象中，或者自动映射)
        if (row['amount'] !== undefined) return row['amount'];

        // 如果还是没找到，尝试常见的金额列名 (作为最后的手段)
        const commonAmountKeys = ['交易金额', '金额', '发生额', 'money', 'amount'];
        for (const key of commonAmountKeys) {
            if (row[key] !== undefined) return row[key];
        }
        return undefined;
    }
}
