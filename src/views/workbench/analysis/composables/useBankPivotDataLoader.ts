import { ref, type ComputedRef } from 'vue'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'
import { cloneForIpc } from '@/utils/ipcPayload'
import {
  buildBankPivotFilterFields,
  type SummaryRow,
} from '../utils/bankPivotUtils'
import type { SortDirection } from '../utils/bankPivotConfig'

type UseBankPivotDataLoaderOptions = {
  caseId: ComputedRef<string | number>
  sourceRowIds: ComputedRef<string[]>
  filters: ComputedRef<Record<string, any>>
  globalSearch: ComputedRef<string>
  summaryGroupField: ComputedRef<string>
}

type SummaryQueryOptions = {
  page?: number
  pageSize?: number
  sortBy?: keyof SummaryRow | ''
  sortOrder?: SortDirection
}

export function useBankPivotDataLoader({
  caseId,
  sourceRowIds,
  filters,
  globalSearch,
  summaryGroupField,
}: UseBankPivotDataLoaderOptions) {
  const pivotLoading = ref(false)
  const summaryRows = ref<SummaryRow[]>([])
  const summaryTotalRows = ref(0)
  const summaryGroupCount = ref(0)

  const generatePivotSummary = async (options: SummaryQueryOptions = {}) => {
    if (!caseId.value || !window.electronAPI?.pivot?.bankSummary) return false
    pivotLoading.value = true
    try {
      const response = await window.electronAPI.pivot.bankSummary({
        caseId: caseId.value,
        dataType: 'bank',
        groupField: summaryGroupField.value,
        filterFields: cloneForIpc(buildBankPivotFilterFields(sourceRowIds.value, filters.value || {})),
        globalSearch: globalSearch.value || undefined,
        page: options.page || 1,
        pageSize: options.pageSize || 100,
        sortBy: options.sortBy || undefined,
        sortOrder: options.sortOrder,
      })
      if (response?.success === false) throw new Error(response.message || '生成统计结果失败')
      const result = response?.data
      summaryRows.value = Array.isArray(result?.rows) ? result.rows : []
      summaryTotalRows.value = Number(result?.totalRows || 0)
      summaryGroupCount.value = Number(result?.totalGroups || 0)
      return true
    } catch (error: any) {
      logger.error('[BankPivotAnalysis] Failed to generate backend summary:', error)
      ElMessage.error(error?.message || '生成统计结果失败')
      summaryRows.value = []
      summaryTotalRows.value = 0
      summaryGroupCount.value = 0
      return false
    } finally {
      pivotLoading.value = false
    }
  }

  return {
    pivotLoading,
    summaryRows,
    summaryTotalRows,
    summaryGroupCount,
    generatePivotSummary,
  }
}
