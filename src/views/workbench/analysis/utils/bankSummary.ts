export type BankTransactionRow = Record<string, any>

export interface BankCardSummaryRow {
  id: string
  account: string
  card_number: string
  bank_name: string
  account_name: string
  id_card: string
  recordCount: number
}

export interface BankSummarySortOptions {
  sortProp?: string
  sortOrder?: string
}

const CARD_FIELDS = ['card_number', 'card_no']
const ACCOUNT_FIELDS = ['account', 'account_number']
const BANK_NAME_FIELDS = ['bank_name', 'open_bank', 'opening_bank', 'open_org_name', 'branch_name', 'account_bank', 'bank']
const ACCOUNT_NAME_FIELDS = ['account_name']
const ID_CARD_FIELDS = ['id_card']

export function getBankSummaryField(row: BankTransactionRow, fields: string[]): string {
  for (const field of fields) {
    const value = String(row?.[field] ?? '').trim()
    if (value) return value
  }
  return ''
}

export function buildBankSummaryRowsFromTransactions(
  rows: unknown,
  options: BankSummarySortOptions = {}
): BankCardSummaryRow[] {
  const summaryMap = new Map<string, BankCardSummaryRow>()

  ;(Array.isArray(rows) ? rows : []).forEach((row: BankTransactionRow) => {
    const cardNumber = getBankSummaryField(row, CARD_FIELDS)
    const account = getBankSummaryField(row, ACCOUNT_FIELDS)
    const key = cardNumber || account || `unknown-${row?.id ?? row?._result_id ?? summaryMap.size + 1}`

    if (!summaryMap.has(key)) {
      summaryMap.set(key, {
        id: key,
        account,
        card_number: cardNumber,
        bank_name: getBankSummaryField(row, BANK_NAME_FIELDS),
        account_name: getBankSummaryField(row, ACCOUNT_NAME_FIELDS),
        id_card: getBankSummaryField(row, ID_CARD_FIELDS),
        recordCount: 0
      })
    }

    const item = summaryMap.get(key)
    if (!item) return

    item.recordCount += 1
    if (!item.account) item.account = account
    if (!item.card_number) item.card_number = cardNumber
    if (!item.bank_name) item.bank_name = getBankSummaryField(row, BANK_NAME_FIELDS)
    if (!item.account_name) item.account_name = getBankSummaryField(row, ACCOUNT_NAME_FIELDS)
    if (!item.id_card) item.id_card = getBankSummaryField(row, ID_CARD_FIELDS)
  })

  const orderMultiplier = options.sortOrder === 'ascending' ? 1 : -1
  const sortProp = options.sortProp || 'recordCount'

  return Array.from(summaryMap.values()).sort((a, b) => {
    if (sortProp === 'recordCount') {
      return (Number(a.recordCount || 0) - Number(b.recordCount || 0)) * orderMultiplier
    }

    return String(a[sortProp as keyof BankCardSummaryRow] || '')
      .localeCompare(String(b[sortProp as keyof BankCardSummaryRow] || ''), 'zh-CN') * orderMultiplier
  })
}
