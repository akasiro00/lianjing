import { uniqueValues } from './analysisFormatters'

export interface BankTransactionDetailTabOptions {
  tabId: string
  title: string
  caseId: string | number | undefined
  filters: Record<string, unknown>
  description?: string
}

export interface RowIdDetailTabOptions extends Omit<BankTransactionDetailTabOptions, 'filters'> {
  rowIds: unknown[]
}

export const normalizeDrilldownValues = (items: unknown[] = []) => uniqueValues(items)

export const createBankTransactionDetailTab = ({
  tabId,
  title,
  caseId,
  filters,
  description = ''
}: BankTransactionDetailTabOptions) => ({
  id: 'bank-transaction-detail',
  props: {
    tabId,
    title,
    caseId,
    filters,
    description
  }
})

export const createRowIdBankTransactionDetailTab = ({
  rowIds,
  ...options
}: RowIdDetailTabOptions) => {
  const ids = normalizeDrilldownValues(rowIds)
  if (ids.length === 0) return null

  return createBankTransactionDetailTab({
    ...options,
    filters: {
      id: ids
    }
  })
}
