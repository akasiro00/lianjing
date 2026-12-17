export type TransactionRow = Record<string, any>

export type SummaryRow = {
  id: string
  groupKey: string | number
  groupLabel: string
  sortValue: number
  totalCount: number
  totalAmount: number
  inCount: number
  inAmount: number
  outCount: number
  outAmount: number
  netInAmount: number
  firstTransactionTime: string
  lastTransactionTime: string
  rowIds: Array<string | number>
}

export type BankDetailStats = {
  count: number
  totalAmount: number
  inAmount: number
  outAmount: number
  netInAmount: number
  balance: number
  hasBalance: boolean
  startTime: number
  endTime: number
}

export type BankDetailStatItem = {
  label: string
  value: string
  className: string
}

