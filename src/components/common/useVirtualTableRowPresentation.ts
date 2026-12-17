import { ref, watch, nextTick, type Ref } from 'vue'
import type { FavoriteMapItem } from '../../../electron/common/types'
import { getVirtualRowIdentity } from './virtualTableRowIdentity'

interface UseVirtualTableRowPresentationOptions {
  data: Ref<any[]>
  paginatedData: Ref<any[]>
  highlightId: Ref<string | number>
  showSelection: Ref<boolean>
  selection: Ref<Set<any>>
  isRangeSelecting: Ref<boolean>
  rangeAnchorIndex: Ref<number>
  rangeCurrentIndex: Ref<number>
  markMap: Ref<Record<string, string>>
  favoriteMap: Ref<Record<string, FavoriteMapItem>>
  currentPage: Ref<number>
  pageSize: Ref<number>
  getRowKey: (row: any) => any
  handleRowContextmenu: (payload: any) => void
  handleTableRowMouseDown: (rowData: any, event: MouseEvent) => void
  handleTableRowMouseEnter: (rowData: any) => void
  handleTableRowClick: (rowData: any, event: MouseEvent) => void
}

export function useVirtualTableRowPresentation({
  data,
  paginatedData,
  highlightId,
  showSelection,
  selection,
  isRangeSelecting,
  rangeAnchorIndex,
  rangeCurrentIndex,
  markMap,
  favoriteMap,
  currentPage,
  pageSize,
  getRowKey,
  handleRowContextmenu,
  handleTableRowMouseDown,
  handleTableRowMouseEnter,
  handleTableRowClick
}: UseVirtualTableRowPresentationOptions) {
  const tableRef = ref<any>(null)

  const rowClass = (row: any) => {
    const rowData = row.rowData || row
    const rowIndex = typeof row.rowIndex === 'number'
      ? row.rowIndex
      : paginatedData.value.findIndex((item: any) => getRowKey(item) === getRowKey(rowData))
    const id = getVirtualRowIdentity(rowData)
    const classes: string[] = []

    if (showSelection.value && selection.value.has(getRowKey(rowData))) {
      classes.push('row-selected')
    }

    if (isRangeSelecting.value && rowIndex >= 0 && rangeAnchorIndex.value >= 0 && rangeCurrentIndex.value >= 0) {
      const rangeStart = Math.min(rangeAnchorIndex.value, rangeCurrentIndex.value)
      const rangeEnd = Math.max(rangeAnchorIndex.value, rangeCurrentIndex.value)
      if (rowIndex >= rangeStart && rowIndex <= rangeEnd) {
        classes.push('row-range-preview')
        if (rowIndex === rangeStart) classes.push('row-range-start')
        if (rowIndex === rangeEnd) classes.push('row-range-end')
      }
    }

    if (!id) return classes.join(' ')

    if (highlightId.value && String(id) === String(highlightId.value)) {
      classes.push('row-highlight')
    }

    const markStyle = markMap.value[String(id)]
    if (markStyle) {
      classes.push(`row-mark-${markStyle}`)
    }

    if (favoriteMap.value[String(id)]) {
      classes.push('row-favorite')
      if (markStyle) {
        classes.push('row-favorite-with-mark')
      }
    }

    return classes.join(' ')
  }

  const scrollToHighlightedRow = async () => {
    const newId = String(highlightId.value || '').trim()
    if (!newId || !data.value || data.value.length === 0) return

    await nextTick()
    const index = data.value.findIndex((row: any) => String(getVirtualRowIdentity(row)) === newId)
    if (index !== -1 && tableRef.value) {
      tableRef.value.scrollToRow(index, 'center')
    }
  }

  watch(
    () => [highlightId.value, data.value, currentPage.value, pageSize.value],
    () => {
      void scrollToHighlightedRow()
    },
    { immediate: true }
  )

  const rowEventHandlers = {
    onContextmenu: handleRowContextmenu,
    onMousedown: ({ rowData, event }: any) => handleTableRowMouseDown(rowData, event),
    onMouseenter: ({ rowData }: any) => handleTableRowMouseEnter(rowData),
    onMousemove: ({ rowData }: any) => handleTableRowMouseEnter(rowData),
    onClick: ({ rowData, event }: any) => handleTableRowClick(rowData, event)
  }

  return {
    tableRef,
    rowClass,
    rowEventHandlers
  }
}
