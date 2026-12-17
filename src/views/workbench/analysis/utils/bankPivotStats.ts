import {
  formatAmount,
  formatDateRange,
  getAbsAmount,
  getRowTimestamp,
  isIncomeRow,
  parseNumber
} from './bankPivotFormatters'
import type { BankDetailStatItem, BankDetailStats, TransactionRow } from './bankPivotTypes'

export const buildBankDetailStats = (rows: TransactionRow[]): BankDetailStats => {
  const latestBalanceByCard = new Map<string, { timestamp: number; balance: number }>()
  let totalAmount = 0
  let inAmount = 0
  let outAmount = 0
  let minTime = Number.POSITIVE_INFINITY
  let maxTime = 0

  rows.forEach((row) => {
    const value = getAbsAmount(row?.amount)
    totalAmount += value
    if (isIncomeRow(row)) inAmount += value
    else outAmount += value

    const timestamp = getRowTimestamp(row)
    if (timestamp > 0) {
      minTime = Math.min(minTime, timestamp)
      maxTime = Math.max(maxTime, timestamp)
    }

    const balance = parseNumber(row?.balance)
    if (Number.isFinite(balance)) {
      const cardKey = String(row?.card_number || row?.account || '__unknown__').trim() || '__unknown__'
      const prev = latestBalanceByCard.get(cardKey)
      const balanceTimestamp = timestamp || 0
      if (!prev || balanceTimestamp >= prev.timestamp) {
        latestBalanceByCard.set(cardKey, { timestamp: balanceTimestamp, balance })
      }
    }
  })

  const balance = Array.from(latestBalanceByCard.values()).reduce((sum, item) => sum + item.balance, 0)

  return {
    count: rows.length,
    totalAmount,
    inAmount,
    outAmount,
    netInAmount: inAmount - outAmount,
    balance,
    hasBalance: latestBalanceByCard.size > 0,
    startTime: Number.isFinite(minTime) ? minTime : 0,
    endTime: maxTime
  }
}

export const buildBankDetailStatItems = (stats: BankDetailStats): BankDetailStatItem[] => ([
  { label: '交易笔数', value: `${stats.count}`, className: '' },
  { label: '交易总额', value: formatAmount(stats.totalAmount), className: '' },
  { label: '转入', value: formatAmount(stats.inAmount), className: 'income' },
  { label: '转出', value: formatAmount(stats.outAmount), className: 'expense' },
  { label: '净转入', value: formatAmount(stats.netInAmount), className: stats.netInAmount < 0 ? 'negative' : 'income' },
  { label: '余额', value: stats.hasBalance ? formatAmount(stats.balance) : '-', className: '' },
  { label: '时间区间', value: formatDateRange(stats.startTime, stats.endTime), className: 'wide' }
])
