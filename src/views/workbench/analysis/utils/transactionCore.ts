export type TransactionRecord = Record<string, any>

export interface RelationEvent {
  tx: TransactionRecord
  subject: any
  timestamp: number
  amount: number
  confidence?: string
  score?: number
  reasons?: string[]
  counterpartyUnknown?: boolean
  matchedCounterpartySubject?: any
}

export interface CashWindowOptions {
  windowMode?: string
  windowHours?: number | string
  amountTolerance?: number | string
}

export const getTransactionAmount = (tx: TransactionRecord): number => Math.abs(Number(tx.amount || 0))

export const isIncomeTransaction = (tx: TransactionRecord): boolean => {
  const flag = String(tx.debit_credit_flag || tx.direction || tx.transaction_type || '').trim()
  if (['收入', '入', '进', '贷', 'C', 'CR', 'credit'].includes(flag)) return true
  if (['支出', '出', '借', 'D', 'DR', 'debit'].includes(flag)) return false
  return Number(tx.amount || 0) > 0
}

export const isOutTransaction = (tx: TransactionRecord): boolean => !isIncomeTransaction(tx)

export const getTransactionTimestamp = (tx: TransactionRecord): number => {
  const raw = tx.transaction_time || tx.trade_time || tx.trans_date || tx.date || tx.created_at
  const timestamp = new Date(raw).getTime()
  return Number.isFinite(timestamp) ? timestamp : 0
}

export const formatDateTime = (value: any): string => {
  const timestamp = typeof value === 'number' ? value : new Date(value || '').getTime()
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '-'
  return new Date(timestamp).toLocaleString('zh-CN', { hour12: false })
}

export const textIncludesAny = (text: any, keywords: any[]): boolean => {
  const normalized = String(text || '').toLowerCase()
  return keywords.some(keyword => normalized.includes(String(keyword).toLowerCase()))
}

export const getTransactionText = (tx: TransactionRecord): string => {
  return [
    tx.transaction_type,
    tx.debit_credit_flag,
    tx.summary,
    tx.abstract,
    tx.remark,
    tx.note,
    tx.channel,
    tx.bank_name,
    tx.merchant,
  ].map(item => String(item || '')).join(' ')
}

export const isCounterpartyEmpty = (tx: TransactionRecord): boolean => {
  return !String(tx.opponent_name || '').trim()
    && !String(tx.opponent_account || '').trim()
    && !String(tx.opponent_card_number || '').trim()
}

export const getCounterpartyIdentity = (tx: TransactionRecord) => {
  const cards = [
    tx.opponent_card_number,
    tx.opponent_account,
    tx.target_account,
  ].map(value => String(value || '').trim()).filter(Boolean)

  const names = [
    tx.opponent_name,
    tx.target_name,
    tx.counter_party,
  ].map(value => String(value || '').trim()).filter(Boolean)

  return {
    cards,
    names,
    isUnknown: cards.length === 0 && names.length === 0,
  }
}

export const isSameDay = (leftTs: number, rightTs: number): boolean => {
  if (!leftTs || !rightTs) return false
  const left = new Date(leftTs)
  const right = new Date(rightTs)
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate()
}

export const isWithinCashWindow = (
  transferTs: number,
  cashTs: number,
  options: CashWindowOptions = {},
): boolean => {
  if (!transferTs || !cashTs) return false
  if (options.windowMode === 'same_day') return isSameDay(transferTs, cashTs)

  const diff = cashTs - transferTs
  const windowMs = Number(options.windowHours || 24) * 60 * 60 * 1000
  if (options.windowMode === 'around') return Math.abs(diff) <= windowMs
  return diff >= 0 && diff <= windowMs
}

export const formatTimeDiff = (transferTs: number, cashTs: number): string => {
  if (!transferTs || !cashTs) return '-'
  const minutes = Math.round(Math.abs(cashTs - transferTs) / 60000)
  if (minutes < 60) return `${minutes}分钟`
  const hours = Math.floor(minutes / 60)
  const remainMinutes = minutes % 60
  if (hours < 24) return remainMinutes ? `${hours}小时${remainMinutes}分钟` : `${hours}小时`
  const days = Math.floor(hours / 24)
  const remainHours = hours % 24
  return remainHours ? `${days}天${remainHours}小时` : `${days}天`
}

export const getTxSubjectText = (event: RelationEvent): string => event.subject?.name || event.tx?.account_name || '未知对象'

export const getTxCardText = (event: RelationEvent): string => event.tx?.card_number || event.tx?.account || '-'

export const getTxOpponentText = (tx: TransactionRecord): string => {
  const name = String(tx.opponent_name || tx.target_name || '').trim()
  const account = String(tx.opponent_account || tx.opponent_card_number || tx.target_account || '').trim()
  if (name && account) return `${name} / ${account}`
  return name || account || '对方未知'
}

