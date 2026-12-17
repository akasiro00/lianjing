import { onMounted, onUnmounted, ref, type ComputedRef, type Ref } from 'vue'

export function isVirtualTableSelectionBlockedTarget(target: EventTarget | null) {
  if (typeof HTMLElement === 'undefined') return false
  if (!(target instanceof HTMLElement)) return false
  return Boolean(target.closest('input, button, a, .el-button, .el-checkbox, .resize-handle'))
}

interface VirtualTableRangeSelectionOptions {
  showSelection: ComputedRef<boolean>
  paginatedData: ComputedRef<any[]>
  selection: Ref<Set<string | number>>
  getRowKey: (row: any) => string | number
  getVisibleRowIndex: (row: any) => number
  clearFilteredSelectionScope: () => void
  emitSelectionChange: () => void
}

export function useVirtualTableRangeSelection(options: VirtualTableRangeSelectionOptions) {
  const isRangeSelecting = ref(false)
  const rangeSelectionMoved = ref(false)
  const rangeAnchorIndex = ref(-1)
  const rangeCurrentIndex = ref(-1)

  const syncRangeSelection = (currentIndex: number) => {
    if (!options.showSelection.value || !isRangeSelecting.value) return
    if (currentIndex < 0 || rangeAnchorIndex.value < 0) return

    const start = Math.min(rangeAnchorIndex.value, currentIndex)
    const end = Math.max(rangeAnchorIndex.value, currentIndex)

    for (let index = start; index <= end; index += 1) {
      const row = options.paginatedData.value[index]
      if (row) {
        options.selection.value.add(options.getRowKey(row))
      }
    }

    options.emitSelectionChange()
  }

  const startRangeSelection = (row: any) => {
    if (!options.showSelection.value) return

    options.clearFilteredSelectionScope()
    rangeSelectionMoved.value = false
    isRangeSelecting.value = true
    rangeAnchorIndex.value = options.getVisibleRowIndex(row)
    rangeCurrentIndex.value = rangeAnchorIndex.value

    if (rangeAnchorIndex.value >= 0) {
      syncRangeSelection(rangeAnchorIndex.value)
    }
  }

  const finishRangeSelection = () => {
    isRangeSelecting.value = false
    rangeSelectionMoved.value = false
    rangeAnchorIndex.value = -1
    rangeCurrentIndex.value = -1
  }

  const handleTableRowMouseDown = (row: any, event: MouseEvent) => {
    if (event.button !== 0) return
    if (isVirtualTableSelectionBlockedTarget(event.target)) return

    event.preventDefault()
    startRangeSelection(row)
  }

  const handleTableRowMouseEnter = (row: any) => {
    if (!isRangeSelecting.value) return

    const currentIndex = options.getVisibleRowIndex(row)
    if (currentIndex < 0 || currentIndex === rangeCurrentIndex.value) return

    rangeSelectionMoved.value = true
    rangeCurrentIndex.value = currentIndex
    syncRangeSelection(currentIndex)
  }

  onMounted(() => {
    window.addEventListener('mouseup', finishRangeSelection)
  })

  onUnmounted(() => {
    window.removeEventListener('mouseup', finishRangeSelection)
  })

  return {
    isRangeSelecting,
    rangeSelectionMoved,
    rangeAnchorIndex,
    rangeCurrentIndex,
    startRangeSelection,
    finishRangeSelection,
    handleTableRowMouseDown,
    handleTableRowMouseEnter,
  }
}
