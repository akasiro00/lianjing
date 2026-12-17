import { computed, ref, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import type { SummaryRow } from '../utils/bankPivotUtils'
import type { SortDirection } from '../utils/bankPivotConfig'

interface SelectionChangeOptions {
  silentEmpty?: boolean
}

interface UseBankPivotSummaryStateOptions {
  summaryRows: Ref<SummaryRow[]>
  onSelectionChange: (selectedRows: SummaryRow[], options?: SelectionChangeOptions) => void
  onClearSelection: () => void
}

// 汇总数据由后端排序+分页（pivot:bank-summary），本 composable 只负责选择状态与排序标记；
// 历史上的客户端排序/切片分支因唯一调用方恒为服务端分页而成为死代码，已删除
export function useBankPivotSummaryState({
  summaryRows,
  onSelectionChange,
  onClearSelection
}: UseBankPivotSummaryStateOptions) {
  const summaryPage = ref(1)
  const summaryPageSize = ref(100)
  const selectedSummaryKeys = ref<Set<string>>(new Set())
  const isSummaryDragging = ref(false)
  const summaryDragMoved = ref(false)
  const summaryDragStartKey = ref('')
  const summarySort = ref<{ key: keyof SummaryRow | ''; direction: SortDirection }>({ key: '', direction: 'asc' })

  const summaryRowOffset = computed(() => (summaryPage.value - 1) * summaryPageSize.value)

  const pagedSummaryRows = computed(() => summaryRows.value)

  const selectedSummaryRows = computed(() => summaryRows.value.filter((row) => selectedSummaryKeys.value.has(row.id)))

  const isAllSummarySelected = computed(() => {
    return summaryRows.value.length > 0 && summaryRows.value.every((row) => selectedSummaryKeys.value.has(row.id))
  })

  const isSummarySelectionIndeterminate = computed(() => {
    const selectedCount = selectedSummaryRows.value.length
    return selectedCount > 0 && selectedCount < summaryRows.value.length
  })

  const notifySelectionChange = (options: SelectionChangeOptions = {}) => {
    if (selectedSummaryRows.value.length === 0) {
      if (!options.silentEmpty) {
        ElMessage.warning('请先选择统计行')
      }
      return
    }

    onSelectionChange(selectedSummaryRows.value, options)
  }

  const isSummaryRowSelected = (row: SummaryRow) => selectedSummaryKeys.value.has(row.id)

  const selectOnlySummaryRow = (row: SummaryRow) => {
    selectedSummaryKeys.value = new Set([row.id])
    notifySelectionChange({ silentEmpty: true })
  }

  const addSummaryRowSelection = (row: SummaryRow) => {
    const next = new Set(selectedSummaryKeys.value)
    next.add(row.id)
    selectedSummaryKeys.value = next
  }

  const toggleSummaryRowSelection = (row: SummaryRow, checked: boolean) => {
    const next = new Set(selectedSummaryKeys.value)
    if (checked) next.add(row.id)
    else next.delete(row.id)
    selectedSummaryKeys.value = next
    notifySelectionChange({ silentEmpty: true })
  }

  const clearSummarySelection = () => {
    selectedSummaryKeys.value = new Set()
    onClearSelection()
  }

  const loadSelectedSummaryDetails = () => {
    notifySelectionChange()
  }

  const setSummarySort = (key: keyof SummaryRow) => {
    if (summarySort.value.key === key) {
      summarySort.value = {
        key,
        direction: summarySort.value.direction === 'asc' ? 'desc' : 'asc'
      }
    } else {
      summarySort.value = {
        key,
        direction: key === 'sortValue' ? 'asc' : 'desc'
      }
    }

    summaryPage.value = 1
  }

  const resetSummaryPage = () => {
    summaryPage.value = 1
  }

  const getSummarySortMark = (key: keyof SummaryRow) => {
    if (summarySort.value.key !== key) return ''
    return summarySort.value.direction === 'asc' ? '▲' : '▼'
  }

  const handleSummaryCheckboxChange = (row: SummaryRow, event: Event) => {
    const target = event.target as HTMLInputElement
    toggleSummaryRowSelection(row, target.checked)
  }

  const handleAllSummaryCheckboxChange = (event: Event) => {
    const target = event.target as HTMLInputElement
    selectedSummaryKeys.value = target.checked
      ? new Set(summaryRows.value.map((row) => row.id))
      : new Set()
    notifySelectionChange({ silentEmpty: true })
  }

  const handleSummaryRowMouseDown = (row: SummaryRow, event: MouseEvent) => {
    if (event.button !== 0) return
    const target = event.target as HTMLElement
    if (target.closest('input, button, a, .el-button')) return

    event.preventDefault()
    summaryDragStartKey.value = row.id
    summaryDragMoved.value = false
    isSummaryDragging.value = true
    addSummaryRowSelection(row)
  }

  const handleSummaryRowMouseEnter = (row: SummaryRow) => {
    if (!isSummaryDragging.value) return
    if (row.id !== summaryDragStartKey.value) summaryDragMoved.value = true
    addSummaryRowSelection(row)
  }

  const handleSummaryRowClick = (row: SummaryRow, event: MouseEvent) => {
    const target = event.target as HTMLElement
    if (target.closest('input, button, a, .el-button')) return
    if (summaryDragMoved.value) {
      summaryDragMoved.value = false
      notifySelectionChange({ silentEmpty: true })
      return
    }

    selectOnlySummaryRow(row)
  }

  const finishSummaryDragSelection = () => {
    if (summaryDragMoved.value && selectedSummaryKeys.value.size > 0) {
      notifySelectionChange({ silentEmpty: true })
    }
    isSummaryDragging.value = false
    summaryDragStartKey.value = ''
  }

  return {
    summaryPage,
    summaryPageSize,
    summarySort,
    summaryRowOffset,
    pagedSummaryRows,
    selectedSummaryRows,
    isAllSummarySelected,
    isSummarySelectionIndeterminate,
    isSummaryRowSelected,
    clearSummarySelection,
    loadSelectedSummaryDetails,
    resetSummaryPage,
    setSummarySort,
    getSummarySortMark,
    handleSummaryCheckboxChange,
    handleAllSummaryCheckboxChange,
    handleSummaryRowMouseDown,
    handleSummaryRowMouseEnter,
    handleSummaryRowClick,
    finishSummaryDragSelection
  }
}
