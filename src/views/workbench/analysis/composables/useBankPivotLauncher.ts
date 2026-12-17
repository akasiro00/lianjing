import { ElMessage } from 'element-plus'
import type { Ref } from 'vue'
import { cloneForIpc } from '@/utils/ipcPayload'

interface UseBankPivotLauncherOptions {
  caseId: Ref<string | number>
  title: Ref<string | undefined>
  filters: Ref<Record<string, any> | undefined>
  searchKeyword: Ref<string>
  selectedRows: Ref<any[]>
  selectedAllFiltered: Ref<boolean>
  total: Ref<number>
  emitOpenTab: (payload: { id: string; props?: Record<string, any> }) => void
}

export function useBankPivotLauncher({
  caseId,
  title,
  filters,
  searchKeyword,
  selectedRows,
  selectedAllFiltered,
  total,
  emitOpenTab,
}: UseBankPivotLauncherOptions) {
  const openPivotFromSelection = () => {
    const selectedIds = selectedAllFiltered.value
      ? []
      : uniqueValues(selectedRows.value.map(row => row?.id ?? row?._result_id))
    const rawFilterIds = filters.value?.id === undefined || filters.value?.id === null
      ? []
      : Array.isArray(filters.value.id) ? filters.value.id : [filters.value.id]
    const filterIds = selectedAllFiltered.value ? [] : uniqueValues(rawFilterIds)
    const rowIds = selectedIds.length > 0 ? selectedIds : filterIds
    const currentFilters = buildCurrentScopeFilters(filters.value, searchKeyword.value)

    if (rowIds.length === 0 && !hasUsableFilters(currentFilters) && total.value <= 0) {
      ElMessage.warning('当前筛选条件下暂无可统计的银行流水')
      return
    }

    const detailTitle = title.value || '交易流水明细'
    const sourceTitle = rowIds.length > 0
      ? `${detailTitle} ${rowIds.length} 条`
      : `${detailTitle} 当前筛选 ${total.value} 条`

    emitOpenTab({
      id: 'bank-pivot-analysis',
      props: {
        tabId: `bank-pivot-detail-${Date.now()}`,
        title: '统计面板',
        sourceTitle,
        caseId: caseId.value,
        ...(rowIds.length > 0 ? { rowIds } : { filters: currentFilters }),
      },
    })
  }

  return {
    openPivotFromSelection,
  }
}

function buildCurrentScopeFilters(filters: Record<string, any> | undefined, searchKeyword: string) {
  return {
    ...cloneForIpc(filters),
    ...(searchKeyword ? { __globalSearch: searchKeyword } : {}),
  }
}

function hasUsableFilters(filters: Record<string, any>) {
  return Object.entries(filters || {}).some(([key, value]) => {
    if (key.startsWith('__')) return String(value ?? '').trim() !== ''
    if (Array.isArray(value)) return value.map(item => String(item ?? '').trim()).filter(Boolean).length > 0
    return String(value ?? '').trim() !== ''
  })
}

function uniqueValues(items: any[]) {
  return Array.from(new Set(items.map(item => String(item ?? '').trim()).filter(Boolean)))
}
