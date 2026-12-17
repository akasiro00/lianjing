import { computed, ref, type ComputedRef } from 'vue'

import {
  isVirtualTableSelectionBlockedTarget,
  useVirtualTableRangeSelection,
} from './useVirtualTableRangeSelection'

export interface VirtualTableSelectionOptions {
  data: ComputedRef<any[]>
  paginatedData: ComputedRef<any[]>
  total: ComputedRef<number>
  showSelection: ComputedRef<boolean>
  serverPagination: ComputedRef<boolean>
  selectAllFiltered: ComputedRef<boolean>
  emitSelectionChange: (rows: any[], meta: { scope: 'filtered' | 'rows'; selectedAllFiltered: boolean; total: number }) => void
  emitSelectAllFiltered: (checked: boolean) => void
}

export function getVirtualTableRowKey(row: any, rows: any[]): string | number {
  const directKey = row?.id ?? row?._result_id ?? row?.row_index
  if (directKey !== undefined && directKey !== null && String(directKey).trim() !== '') {
    return directKey
  }

  const rowIndex = rows.indexOf(row)
  return [
    row?.transaction_time,
    row?.card_number,
    row?.account,
    row?.amount,
    row?.opponent_account,
    row?.opponent_name,
    rowIndex
  ].map((item) => String(item ?? '')).join('|')
}

export function useVirtualTableSelection(options: VirtualTableSelectionOptions) {
  const selection = ref<Set<string | number>>(new Set())
  const allFilteredSelected = ref(false)

  const getRowKey = (row: any) => getVirtualTableRowKey(row, options.data.value)

  const isAllSelected = computed(() => {
    if (!options.data.value || options.data.value.length === 0) return false
    if (allFilteredSelected.value) return true
    return options.data.value.every((row) => selection.value.has(getRowKey(row)))
  })

  const isSelectionIndeterminate = computed(() => {
    if (allFilteredSelected.value) return false
    if (!options.data.value || options.data.value.length === 0) return false
    const count = options.data.value.filter((row) => selection.value.has(getRowKey(row))).length
    return count > 0 && count < options.data.value.length
  })

  const getVisibleRowIndex = (row: any) => {
    const key = getRowKey(row)
    return options.paginatedData.value.findIndex((item) => getRowKey(item) === key)
  }

  const emitSelectionChange = () => {
    const selectedRows = options.data.value.filter((row) => selection.value.has(getRowKey(row)))
    options.emitSelectionChange(selectedRows, {
      scope: allFilteredSelected.value ? 'filtered' : 'rows',
      selectedAllFiltered: allFilteredSelected.value,
      total: options.total.value
    })
  }

  const toggleAllSelection = () => {
    if (options.serverPagination.value && options.selectAllFiltered.value) {
      allFilteredSelected.value = !allFilteredSelected.value
      selection.value.clear()
      emitSelectionChange()
      options.emitSelectAllFiltered(allFilteredSelected.value)
      return
    }

    if (isAllSelected.value) {
      options.data.value.forEach((row) => selection.value.delete(getRowKey(row)))
    } else {
      options.data.value.forEach((row) => selection.value.add(getRowKey(row)))
    }
    emitSelectionChange()
  }

  const toggleRowSelection = (row: any, checked: any) => {
    if (allFilteredSelected.value) {
      allFilteredSelected.value = false
    }
    const key = getRowKey(row)
    if (checked) selection.value.add(key)
    else selection.value.delete(key)
    emitSelectionChange()
  }

  const selectOnlyRow = (row: any) => {
    if (!options.showSelection.value) return
    allFilteredSelected.value = false
    selection.value.clear()
    selection.value.add(getRowKey(row))
    emitSelectionChange()
  }

  const {
    isRangeSelecting,
    rangeSelectionMoved,
    rangeAnchorIndex,
    rangeCurrentIndex,
    startRangeSelection,
    finishRangeSelection,
    handleTableRowMouseDown,
    handleTableRowMouseEnter,
  } = useVirtualTableRangeSelection({
    showSelection: options.showSelection,
    paginatedData: options.paginatedData,
    selection,
    getRowKey,
    getVisibleRowIndex,
    clearFilteredSelectionScope: () => {
      allFilteredSelected.value = false
    },
    emitSelectionChange,
  })

  const handleTableRowClick = (row: any, event: MouseEvent) => {
    if (isRangeSelecting.value) return
    if (rangeSelectionMoved.value) {
      rangeSelectionMoved.value = false
      return
    }
    if (isVirtualTableSelectionBlockedTarget(event.target)) return
    selectOnlyRow(row)
  }

  const getSelectedRowsInLoadedData = () => {
    return options.data.value.filter((row) => selection.value.has(getRowKey(row)))
  }

  const resetSelectionForPageData = () => {
    finishRangeSelection()
    if (!allFilteredSelected.value) {
      selection.value.clear()
    }
    emitSelectionChange()
  }

  const resetSelectionScope = () => {
    allFilteredSelected.value = false
    selection.value.clear()
    finishRangeSelection()
    emitSelectionChange()
  }

  return {
    selection,
    allFilteredSelected,
    isRangeSelecting,
    rangeSelectionMoved,
    rangeAnchorIndex,
    rangeCurrentIndex,
    isAllSelected,
    isSelectionIndeterminate,
    getRowKey,
    getVisibleRowIndex,
    emitSelectionChange,
    toggleAllSelection,
    toggleRowSelection,
    selectOnlyRow,
    startRangeSelection,
    finishRangeSelection,
    handleTableRowMouseDown,
    handleTableRowMouseEnter,
    handleTableRowClick,
    getSelectedRowsInLoadedData,
    resetSelectionForPageData,
    resetSelectionScope
  }
}
