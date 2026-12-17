import { computed, ref, type ComputedRef } from 'vue'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'
import { cloneForIpc } from '@/utils/ipcPayload'
import {
  buildBankDetailStatItems,
  buildBankDetailStats,
  buildBankPivotFilterFields,
  parseTimestampValue,
  uniqueStringValues,
  type BankDetailStats,
  type SummaryRow,
  type TransactionRow,
} from '../utils/bankPivotUtils'
import type { PanelDisplayMode } from '../utils/bankPivotConfig'

type OpenTabPayload = { id: string; props?: Record<string, any> }

type UseBankPivotDetailStateOptions = {
  caseId: ComputedRef<string | number>
  sourceRowIds: ComputedRef<string[]>
  filters: ComputedRef<Record<string, any>>
  globalSearch: ComputedRef<string>
  summaryGroupField: ComputedRef<string>
  summaryDisplayLabel: ComputedRef<string>
  onOpenTab: (payload: OpenTabPayload) => void
}

export function useBankPivotDetailState({
  caseId,
  sourceRowIds,
  filters,
  globalSearch,
  summaryGroupField,
  summaryDisplayLabel,
  onOpenTab,
}: UseBankPivotDetailStateOptions) {
  const detailRows = ref<TransactionRow[]>([])
  const detailLoading = ref(false)
  const detailTitle = ref('')
  const detailTotal = ref(0)
  const detailCurrentPage = ref(1)
  const detailPageSize = ref(100)
  const detailSearchKeyword = ref('')
  const detailOrderBy = ref('transaction_time')
  const detailOrderDir = ref<'asc' | 'desc'>('desc')
  const selectedDetailRows = ref<TransactionRow[]>([])
  const selectedSummaryRows = ref<SummaryRow[]>([])
  const backendDetailStats = ref<BankDetailStats | null>(null)
  const panelDisplayMode = ref<PanelDisplayMode>('split')

  const showPivotPanel = computed(() => panelDisplayMode.value !== 'detail')
  const showDetailPanel = computed(() => panelDisplayMode.value !== 'pivot')
  const detailExportOptions = computed(() => ({
    clientSide: true,
    fileName: `统计面板明细_${new Date().toISOString().slice(0, 10)}`,
    caseId: caseId.value,
    dataType: 'bank',
  }))
  const detailStats = computed(() => {
    // 用户勾选了行 → 统计勾选行（本地计算）；
    // 未勾选 → 优先使用后端返回的全量统计（跨页口径正确），后端未返回时退化为当前页统计
    if (selectedDetailRows.value.length > 0) return buildBankDetailStats(selectedDetailRows.value)
    return backendDetailStats.value ?? buildBankDetailStats(detailRows.value)
  })
  const detailStatItems = computed(() => buildBankDetailStatItems(detailStats.value))

  const resetDetails = () => {
    detailRows.value = []
    selectedDetailRows.value = []
    selectedSummaryRows.value = []
    backendDetailStats.value = null
    detailTitle.value = ''
    detailTotal.value = 0
    detailCurrentPage.value = 1
  }

  const loadDetailPage = async () => {
    if (!caseId.value || !window.electronAPI?.pivot?.bankDrilldown || selectedSummaryRows.value.length === 0) return false
    detailLoading.value = true
    try {
      const response = await window.electronAPI.pivot.bankDrilldown({
        caseId: caseId.value,
        dataType: 'bank',
        groupField: summaryGroupField.value,
        groupKeys: selectedSummaryRows.value.map(row => row.groupKey),
        filterFields: cloneForIpc(buildBankPivotFilterFields(sourceRowIds.value, filters.value || {})),
        globalSearch: [globalSearch.value, detailSearchKeyword.value].map(value => value.trim()).filter(Boolean).join(' ') || undefined,
        page: detailCurrentPage.value,
        pageSize: detailPageSize.value,
        orderBy: detailOrderBy.value,
        orderDir: detailOrderDir.value,
      })
      if (response?.success === false) throw new Error(response.message || '加载统计明细失败')
      const result = response?.data
      detailRows.value = Array.isArray(result?.data) ? result.data : []
      detailTotal.value = Number(result?.total || 0)
      const stats = result?.stats
      backendDetailStats.value = stats ? {
        count: Number(stats.count || 0),
        totalAmount: Number(stats.totalAmount || 0),
        inAmount: Number(stats.inAmount || 0),
        outAmount: Number(stats.outAmount || 0),
        netInAmount: Number(stats.netInAmount || 0),
        balance: Number(stats.balance || 0),
        hasBalance: Boolean(stats.hasBalance),
        startTime: parseTimestampValue(stats.startTime),
        endTime: parseTimestampValue(stats.endTime),
      } : null
      selectedDetailRows.value = []
      detailTitle.value = `已选 ${selectedSummaryRows.value.length} 个 ${summaryDisplayLabel.value}，合并明细 ${detailTotal.value} 条`
      return true
    } catch (error: any) {
      logger.error('[BankPivotAnalysis] Failed to load backend drilldown:', error)
      ElMessage.error(error?.message || '加载统计明细失败')
      detailRows.value = []
      detailTotal.value = 0
      backendDetailStats.value = null
      return false
    } finally {
      detailLoading.value = false
    }
  }

  const applySummaryDetailsSelection = async (rows: SummaryRow[]) => {
    selectedSummaryRows.value = [...rows]
    detailCurrentPage.value = 1
    await loadDetailPage()
  }
  const handleDetailPageChange = async (page: number) => {
    detailCurrentPage.value = page
    await loadDetailPage()
  }
  const handleDetailPageSizeChange = async (pageSize: number) => {
    detailPageSize.value = pageSize
    detailCurrentPage.value = 1
    await loadDetailPage()
  }
  const handleDetailSearch = async (keyword: string) => {
    detailSearchKeyword.value = String(keyword || '').trim()
    detailCurrentPage.value = 1
    await loadDetailPage()
  }
  const handleDetailSortChange = async ({ prop, order }: { prop: string; order: string }) => {
    detailOrderBy.value = prop || 'transaction_time'
    detailOrderDir.value = order === 'ascending' ? 'asc' : 'desc'
    detailCurrentPage.value = 1
    await loadDetailPage()
  }
  const handleDetailSelectionChange = (selection: TransactionRow[]) => {
    selectedDetailRows.value = Array.isArray(selection) ? selection : []
  }
  const getRowIds = (rows: TransactionRow[]) => uniqueStringValues(rows.map(row => row?.id ?? row?._result_id))
  const openNestedPivot = () => {
    const sourceRows = selectedDetailRows.value.length > 0 ? selectedDetailRows.value : detailRows.value
    const rowIds = getRowIds(sourceRows)
    if (rowIds.length === 0) {
      ElMessage.warning('当前明细缺少可统计的流水ID')
      return
    }
    onOpenTab({
      id: 'bank-pivot-analysis',
      props: {
        tabId: `bank-pivot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: '统计面板',
        sourceTitle: detailTitle.value || '透视下钻流水',
        caseId: caseId.value,
        rowIds,
      },
    })
  }

  return {
    detailRows,
    detailLoading,
    detailTitle,
    detailTotal,
    detailCurrentPage,
    selectedDetailRows,
    detailPageSize,
    panelDisplayMode,
    showPivotPanel,
    showDetailPanel,
    detailExportOptions,
    detailStatItems,
    resetDetails,
    applySummaryDetailsSelection,
    handleDetailPageChange,
    handleDetailPageSizeChange,
    handleDetailSearch,
    handleDetailSortChange,
    handleDetailSelectionChange,
    openNestedPivot,
  }
}
