import {
  firstTextValue,
  getAmountToken,
  getDateToken
} from './virtualDataTableUtils'

export interface BankDetailAction {
  title: string
  filters: Record<string, any>
  globalSearch?: string
  locateQuery?: string
  highlightId?: string | number
  focusFirstResult?: boolean
}

export function getContextRowId(row: any): string | number {
  return row?._result_id ?? row?.id ?? row?.row_index ?? ''
}

export function clonePlain<T>(value: T): T {
  if (value === undefined || value === null) return value
  return JSON.parse(JSON.stringify(value))
}

export function buildAddressQueryAction(row: any): BankDetailAction | null {
  const address = firstTextValue(row, [
    'trading_outlet',
    'branch_name',
    'merchant',
    'location',
    'address',
    'ip_address',
    'terminal_number'
  ])
  if (!address) return null

  return {
    title: `关联地址查询：${address.value}`,
    filters: { [address.field]: address.value }
  }
}

export function buildOwnAccountLocateAction(
  row: any,
  currentRowId: string | number
): BankDetailAction | null {
  const owner = firstTextValue(row, ['card_number', 'account'])
  if (!owner) return null

  return {
    title: `本方账户定位：${owner.value}`,
    filters: { [owner.field]: owner.value },
    highlightId: currentRowId
  }
}

export function buildCounterpartyLocateAction(row: any): BankDetailAction | null {
  const counterparty = firstTextValue(row, [
    'opponent_card_number',
    'opponent_account',
    'opponent_name'
  ])
  if (!counterparty) return null

  const targetField = counterparty.field === 'opponent_name'
    ? 'account_name'
    : (counterparty.field === 'opponent_account' ? 'account' : 'card_number')

  return {
    title: `对方账户定位：${counterparty.value}`,
    filters: { [targetField]: counterparty.value },
    locateQuery: [getAmountToken(row), getDateToken(row)].filter(Boolean).join(' ')
  }
}

export function buildSuspectedRelatedAction(
  row: any,
  currentRowId: string | number
): BankDetailAction | null {
  const amount = getAmountToken(row)
  const date = getDateToken(row)
  if (!amount || !date) return null

  return {
    title: `疑似关联流水：${date} ${amount}`,
    filters: {
      amount,
      transaction_time: date
    },
    highlightId: currentRowId
  }
}

export function buildSelectedRowsAction(
  rows: any[],
  getRowId: (row: any) => string | number
): BankDetailAction | null {
  const ids = rows.map((row) => getRowId(row)).filter(Boolean)
  if (ids.length === 0) return null

  return {
    title: `选中流水 ${ids.length} 条`,
    filters: { id: ids },
    highlightId: ids.length === 1 ? ids[0] : ''
  }
}
