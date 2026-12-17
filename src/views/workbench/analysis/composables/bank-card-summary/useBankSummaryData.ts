import { computed, ref, type Ref } from 'vue'
import { ElMessage } from 'element-plus'

import { logger } from '@/utils/logger'
import { buildBankSummaryRowsFromTransactions } from '../../utils/bankSummary'

interface UseBankSummaryDataOptions {
  caseId: Ref<string | number | undefined>
  selectedBankCards: Ref<string[]>
}

const getOrderDir = (sortOrder: string) => {
  if (sortOrder === 'ascending') return 'asc'
  if (sortOrder === 'descending') return 'desc'
  return undefined
}

export function useBankSummaryData({
  caseId,
  selectedBankCards
}: UseBankSummaryDataOptions) {
  const bankData = ref<any[]>([])
  const bankTotal = ref(0)
  const bankSummaryTotal = ref(0)
  const bankPage = ref(1)
  const bankPageSize = ref(50)
  const bankLoading = ref(false)
  const bankSearchKeyword = ref('')
  const bankSortProp = ref('recordCount')
  const bankSortOrder = ref('descending')

  const bankExportOptions = computed(() => ({
    clientSide: true,
    fileName: '银行卡信息汇总',
    includeHiddenColumns: false
  }))

  const showBankEmptyHint = computed(() => {
    return !bankLoading.value && bankData.value.length === 0
  })

  const resetBankData = () => {
    bankData.value = []
    bankTotal.value = 0
    bankSummaryTotal.value = 0
  }

  const fetchBankData = async () => {
    if (!caseId.value || selectedBankCards.value.length === 0 || !window.electronAPI?.data?.get) {
      resetBankData()
      return
    }

    bankLoading.value = true
    try {
      if (typeof window.electronAPI.data.getBankCardSummaries === 'function') {
        const res = await window.electronAPI.data.getBankCardSummaries({
          caseId: caseId.value,
          dataType: 'bank',
          page: bankPage.value,
          pageSize: bankPageSize.value,
          filters: { card_number: selectedBankCards.value },
          globalSearch: bankSearchKeyword.value,
          orderBy: bankSortProp.value || undefined,
          orderDir: getOrderDir(bankSortOrder.value)
        })

        if (res?.success === false) {
          throw new Error(res.message || '查询银行卡信息失败')
        }

        bankData.value = Array.isArray(res?.data) ? res.data : []
        bankSummaryTotal.value = Number(res?.total || 0)
        bankTotal.value = Number(res?.totalTransactions || 0)
        return
      }

      const fallbackLimit = 100000
      const res = await window.electronAPI.data.get({
        caseId: caseId.value,
        dataType: 'bank',
        page: 1,
        pageSize: fallbackLimit,
        filters: { card_number: selectedBankCards.value },
        globalSearch: bankSearchKeyword.value,
        orderBy: bankSortProp.value || undefined,
        orderDir: getOrderDir(bankSortOrder.value)
      })

      if (res?.success === false) {
        throw new Error(res.message || '查询银行卡信息失败')
      }

      const summaryRows = buildBankSummaryRowsFromTransactions(res?.data, {
        sortProp: bankSortProp.value || 'recordCount',
        sortOrder: bankSortOrder.value || 'descending'
      })
      bankSummaryTotal.value = summaryRows.length
      bankData.value = summaryRows.slice((bankPage.value - 1) * bankPageSize.value, bankPage.value * bankPageSize.value)
      bankTotal.value = Number(res?.total || 0)
      if (bankTotal.value > fallbackLimit) {
        ElMessage.warning(`当前仅基于前 ${fallbackLimit} 条流水生成银行卡信息，建议缩小范围后重新分析`)
      }
    } catch (error: any) {
      logger.error('[Analysis] Failed to fetch bank data:', error)
      ElMessage.error(error?.message || '查询银行卡信息失败')
      resetBankData()
    } finally {
      bankLoading.value = false
    }
  }

  const handleBankSearch = (keyword: unknown) => {
    bankSearchKeyword.value = String(keyword || '').trim()
    bankPage.value = 1
    fetchBankData()
  }

  const handleBankPageChange = (page: number) => {
    bankPage.value = page
    fetchBankData()
  }

  const handleBankPageSizeChange = (pageSize: number) => {
    bankPageSize.value = pageSize
    bankPage.value = 1
    fetchBankData()
  }

  const handleBankSortChange = ({ prop, order }: { prop?: string; order?: string }) => {
    bankSortProp.value = prop || ''
    bankSortOrder.value = order || ''
    bankPage.value = 1
    fetchBankData()
  }

  return {
    bankData,
    bankTotal,
    bankSummaryTotal,
    bankPage,
    bankPageSize,
    bankLoading,
    bankSearchKeyword,
    bankExportOptions,
    showBankEmptyHint,
    fetchBankData,
    handleBankSearch,
    handleBankPageChange,
    handleBankPageSizeChange,
    handleBankSortChange
  }
}
