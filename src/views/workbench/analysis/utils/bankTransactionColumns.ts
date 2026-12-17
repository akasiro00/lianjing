import { getFieldLabel } from '@/utils/fields'

export const bankTransactionColumns = [
  { key: 'transaction_time', label: getFieldLabel('bank', 'transaction_time'), minWidth: 170, sortable: true },
  { key: 'account_name', label: getFieldLabel('bank', 'account_name'), minWidth: 120 },
  { key: 'card_number', label: getFieldLabel('bank', 'card_number'), minWidth: 190 },
  { key: 'bank_name', label: getFieldLabel('bank', 'bank_name'), minWidth: 120 },
  { key: 'debit_credit_flag', label: getFieldLabel('bank', 'debit_credit_flag'), minWidth: 90 },
  { key: 'amount', label: getFieldLabel('bank', 'amount'), minWidth: 120, sortable: true },
  { key: 'balance', label: getFieldLabel('bank', 'balance'), minWidth: 120, sortable: true },
  { key: 'opponent_name', label: getFieldLabel('bank', 'opponent_name'), minWidth: 140 },
  { key: 'opponent_account', label: getFieldLabel('bank', 'opponent_account'), minWidth: 190 },
  { key: 'summary', label: getFieldLabel('bank', 'summary'), minWidth: 180 },
  { key: 'remark', label: getFieldLabel('bank', 'remark'), minWidth: 160 },
  // 审查报告 M-9：每条流水能回溯到源文件的工作表和行
  { key: 'source_location', label: '来源（文件 / 工作表 / 行）', minWidth: 260 },
]
