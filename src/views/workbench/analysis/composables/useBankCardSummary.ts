import type { Ref } from 'vue'

import { bankSummaryColumns } from './bank-card-summary/bankSummaryColumns'
import { useBankSummaryData } from './bank-card-summary/useBankSummaryData'
import { useBankSummaryDrilldown } from './bank-card-summary/useBankSummaryDrilldown'

interface UseBankCardSummaryOptions {
  caseId: Ref<string | number | undefined>
  selectedBankCards: Ref<string[]>
  bankScopeText: Ref<string>
  openTab: (tab: unknown) => void
}

export { bankSummaryColumns }

export const useBankCardSummary = ({
  caseId,
  selectedBankCards,
  bankScopeText,
  openTab
}: UseBankCardSummaryOptions) => {
  const bankSummaryData = useBankSummaryData({
    caseId,
    selectedBankCards
  })

  const bankSummaryDrilldown = useBankSummaryDrilldown({
    caseId,
    selectedBankCards,
    bankScopeText,
    bankTotal: bankSummaryData.bankTotal,
    openTab
  })

  return {
    ...bankSummaryData,
    bankColumns: bankSummaryColumns,
    ...bankSummaryDrilldown
  }
}
