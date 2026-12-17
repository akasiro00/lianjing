import { markRaw } from 'vue'
import {
  Clock,
  Coin,
  Location,
  Money,
  More,
  PriceTag,
  Tickets,
  User,
  Wallet,
} from '@element-plus/icons-vue'
import { getFieldLabel } from '@/utils/fields'

export type PanelDisplayMode = 'split' | 'pivot' | 'detail'
export type SortDirection = 'asc' | 'desc'
export type PivotModeChild = { key: string; label: string; field: string }

export type PivotMode = {
  key: string
  label: string
  icon: any
  fields: string[]
  defaultField?: string
  children?: PivotModeChild[]
}

export const virtualFieldLabels: Record<string, string> = {
  transaction_time__year: '交易年份',
  transaction_time__month: '交易月份档',
  transaction_time__day: '交易日期档',
  amount__thousand: '千元档',
  amount__ten_thousand: '万元档',
  amount__hundred_thousand: '十万元档',
  amount__million: '百万元档',
  amount__ten_million: '千万元档',
  balance__thousand: '余额千元档',
  balance__ten_thousand: '余额万元档',
  balance__hundred_thousand: '余额十万元档',
  balance__million: '余额百万元档',
  balance__ten_million: '余额千万元档',
}

export const pivotModes: PivotMode[] = [
  { key: 'owner', label: '按本方信息分析', icon: markRaw(User), fields: ['account_name', 'card_number', 'account', 'id_card', 'bank_name'] },
  { key: 'counterparty', label: '按对方信息分析', icon: markRaw(Money), fields: ['opponent_name', 'opponent_account', 'opponent_card_number', 'opponent_bank', 'opponent_id_card'] },
  {
    key: 'time',
    label: '按交易时间分析',
    icon: markRaw(Clock),
    fields: ['transaction_time__year', 'transaction_time__month', 'transaction_time__day', 'transaction_time'],
    defaultField: 'transaction_time__month',
    children: [
      { key: 'year', label: '按年统计', field: 'transaction_time__year' },
      { key: 'month', label: '按月统计', field: 'transaction_time__month' },
      { key: 'day', label: '按日统计', field: 'transaction_time__day' },
    ],
  },
  {
    key: 'amount',
    label: '按交易金额分析',
    icon: markRaw(Coin),
    fields: ['amount__thousand', 'amount__ten_thousand', 'amount__hundred_thousand', 'amount__million', 'amount__ten_million', 'amount'],
    defaultField: 'amount__ten_thousand',
    children: [
      { key: 'thousand', label: '按千元档', field: 'amount__thousand' },
      { key: 'ten-thousand', label: '按万元档', field: 'amount__ten_thousand' },
      { key: 'hundred-thousand', label: '按十万元档', field: 'amount__hundred_thousand' },
      { key: 'million', label: '按百万元档', field: 'amount__million' },
      { key: 'ten-million', label: '按千万元档', field: 'amount__ten_million' },
    ],
  },
  { key: 'feature', label: '按交易特征分析', icon: markRaw(PriceTag), fields: ['debit_credit_flag', 'transaction_type', 'channel', 'transaction_code'] },
  { key: 'location', label: '按交易地点分析', icon: markRaw(Location), fields: ['trading_outlet', 'branch_name', 'merchant', 'terminal_number'] },
  {
    key: 'balance',
    label: '按交易余额分析',
    icon: markRaw(Wallet),
    fields: ['balance__thousand', 'balance__ten_thousand', 'balance__hundred_thousand', 'balance__million', 'balance__ten_million', 'balance'],
    defaultField: 'balance__ten_thousand',
    children: [
      { key: 'thousand', label: '按千元档', field: 'balance__thousand' },
      { key: 'ten-thousand', label: '按万元档', field: 'balance__ten_thousand' },
      { key: 'hundred-thousand', label: '按十万元档', field: 'balance__hundred_thousand' },
      { key: 'million', label: '按百万元档', field: 'balance__million' },
      { key: 'ten-million', label: '按千万元档', field: 'balance__ten_million' },
    ],
  },
  { key: 'summary', label: '按摘要分析', icon: markRaw(Tickets), fields: ['summary', 'remark'] },
  { key: 'other', label: '按其他信息分析', icon: markRaw(More), fields: ['teller_code', 'serial_number', 'currency', 'ip_address', 'device_info'] },
]

export const bankPivotDetailColumns = [
  { key: 'transaction_time', label: getFieldLabel('bank', 'transaction_time'), minWidth: 170, sortable: true },
  { key: 'account_name', label: getFieldLabel('bank', 'account_name'), minWidth: 120 },
  { key: 'card_number', label: getFieldLabel('bank', 'card_number'), minWidth: 190 },
  { key: 'bank_name', label: getFieldLabel('bank', 'bank_name'), minWidth: 120 },
  { key: 'debit_credit_flag', label: getFieldLabel('bank', 'debit_credit_flag'), minWidth: 90 },
  { key: 'amount', label: getFieldLabel('bank', 'amount'), minWidth: 120, sortable: true },
  { key: 'balance', label: getFieldLabel('bank', 'balance'), minWidth: 120, sortable: true },
  { key: 'opponent_name', label: getFieldLabel('bank', 'opponent_name'), minWidth: 140 },
  { key: 'opponent_account', label: getFieldLabel('bank', 'opponent_account'), minWidth: 190 },
  { key: 'opponent_bank', label: getFieldLabel('bank', 'opponent_bank'), minWidth: 160 },
  { key: 'summary', label: getFieldLabel('bank', 'summary'), minWidth: 180 },
  { key: 'remark', label: getFieldLabel('bank', 'remark'), minWidth: 160 },
]
