import { ref, type Ref } from 'vue'
import { ElMessage } from 'element-plus'

import {
  createBankTransactionDetailTab,
  normalizeDrilldownValues
} from '../../utils/analysisDrilldown'

interface UseBankSummaryDrilldownOptions {
  caseId: Ref<string | number | undefined>
  selectedBankCards: Ref<string[]>
  bankScopeText: Ref<string>
  bankTotal: Ref<number>
  openTab: (tab: unknown) => void
}

export function useBankSummaryDrilldown({
  caseId,
  selectedBankCards,
  bankScopeText,
  bankTotal,
  openTab
}: UseBankSummaryDrilldownOptions) {
  const selectedBankRows = ref<any[]>([])

  const handleBankSelectionChange = (selection: unknown) => {
    selectedBankRows.value = Array.isArray(selection) ? selection : []
  }

  const openSelectedBankTransactions = () => {
    if (!caseId.value) {
      ElMessage.warning('请先选择案件')
      return
    }

    const selectedSummaryRows = selectedBankRows.value
    const selectedCards = selectedSummaryRows.length > 0
      ? normalizeDrilldownValues(selectedSummaryRows.map((row) => row?.card_number || row?.card_no))
      : selectedBankCards.value
    const selectedAccounts = selectedSummaryRows.length > 0
      ? normalizeDrilldownValues(selectedSummaryRows.map((row) => row?.account || row?.account_number))
      : []

    const filters: Record<string, string[]> = {}
    if (selectedCards.length > 0) {
      filters.card_number = selectedCards
    } else if (selectedAccounts.length > 0) {
      filters.account = selectedAccounts
    }

    const selectedCount = selectedCards.length || selectedAccounts.length
    if (selectedCount === 0) {
      ElMessage.warning('请先选择对象、银行卡，或勾选要查看的银行卡信息')
      return
    }

    const selectedRecordCount = selectedSummaryRows.reduce((sum, row) => sum + Number(row?.recordCount || 0), 0)
    const description = selectedSummaryRows.length > 0
      ? `已勾选 ${selectedSummaryRows.length} 条银行卡信息，共 ${selectedRecordCount} 条流水`
      : `${bankScopeText.value}，共 ${bankTotal.value} 条流水`

    openTab(createBankTransactionDetailTab({
      tabId: `bank-detail-selected-${Date.now()}`,
      title: `交易流水(${selectedCount}张卡)`,
      caseId: caseId.value,
      filters,
      description
    }))
  }

  return {
    selectedBankRows,
    handleBankSelectionChange,
    openSelectedBankTransactions
  }
}
