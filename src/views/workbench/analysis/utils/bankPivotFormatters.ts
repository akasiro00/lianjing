import type { TransactionRow } from './bankPivotTypes'

export const EMPTY_BANK_PIVOT_LABEL = '(空白)'

export const parseNumber = (value: any): number => {
  const normalized = String(value ?? '').replace(/,/g, '').replace(/[^\d.-]/g, '').trim()
  if (!normalized) return Number.NaN
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : 0
}

export const getAbsAmount = (value: any): number => {
  const parsed = parseNumber(value)
  return Number.isFinite(parsed) ? Math.abs(parsed) : 0
}

export const uniqueStringValues = (items: any[]): string[] => {
  return Array.from(new Set(items.map((item) => String(item ?? '').trim()).filter(Boolean)))
}

export const parseTimestampValue = (value: any): number => {
  const text = String(value ?? '').trim()
  if (!text) return 0

  const normalized = text
    .replace(/[年月]/g, '-')
    .replace(/日/g, '')
    .replace(/\./g, '-')
    .replace(/\//g, '-')

  const direct = new Date(normalized).getTime()
  if (Number.isFinite(direct)) return direct

  const match = normalized.match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):?(\d{1,2})?:?(\d{1,2})?)?/)
  if (!match) return 0

  const [, year, month, day, hour = '0', minute = '0', second = '0'] = match
  const parsed = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second)
  ).getTime()

  return Number.isFinite(parsed) ? parsed : 0
}

export const isIncomeRow = (row: TransactionRow): boolean => {
  const flag = String(row?.debit_credit_flag || row?.direction || row?.transaction_type || '').trim().toLowerCase()
  if (['收入', '入', '进', '贷', 'c', 'cr', 'credit'].includes(flag)) return true
  if (['支出', '出', '借', 'd', 'dr', 'debit'].includes(flag)) return false
  if (['收入', '转入', '收款', '入账', '贷方', 'credit'].some((item) => flag.includes(item))) return true
  if (['支出', '转出', '付款', '出账', '借方', 'debit'].some((item) => flag.includes(item))) return false
  return parseNumber(row?.amount) > 0
}

export const getRowTimestamp = (row: TransactionRow): number => {
  const raw = row?.transaction_time || row?.trade_time || row?.trans_date || row?.date
  return parseTimestampValue(raw)
}

export const formatAmount = (value: number): string => {
  return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export const formatInteger = (value: number): string => {
  return Number(value || 0).toLocaleString('zh-CN', { maximumFractionDigits: 0 })
}

export const formatDate = (timestamp: number): string => {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}年${month}月${day}日`
}

export const formatDateRange = (start: number, end: number): string => {
  if (!start || !end) return '-'
  const startText = formatDate(start)
  const endText = formatDate(end)
  return startText === endText ? startText : `${startText}至${endText}`
}

export const formatDateTime = (row: TransactionRow): string => {
  const raw = String(row?.transaction_time || row?.trade_time || row?.trans_date || row?.date || '').trim()
  return raw || ''
}
