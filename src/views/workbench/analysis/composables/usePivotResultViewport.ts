import { computed, reactive, ref } from 'vue'
import { getPivotMinimumTableWidth, type PivotLeafColumnNode, type PivotRenderedRow } from '../utils/pivotResultTable'

interface RefLike<T> {
  value: T
}

interface UsePivotResultViewportOptions {
  rowFields: RefLike<string[]>
  leafColumnNodes: RefLike<PivotLeafColumnNode[]>
  renderedRows: RefLike<PivotRenderedRow[]>
  isSelectableEnabled: () => boolean
  largeDatasetThreshold?: number
}

const SELECT_COL_WIDTH = 40
const INDEX_COL_WIDTH = 66
const ROW_HEADER_WIDTH = 180
const DATA_COL_WIDTH = 132

export const usePivotResultViewport = ({
  rowFields,
  leafColumnNodes,
  renderedRows,
  isSelectableEnabled,
  largeDatasetThreshold = 100
}: UsePivotResultViewportOptions) => {
  const tableContainerRef = ref<HTMLElement | null>(null)
  const headerWrapperRef = ref<HTMLElement | null>(null)
  const tableWidth = ref(1000)
  let isSyncingScroll = false

  const virtualScrollConfig = reactive({
    enabled: false,
    rowHeight: 34,
    viewportHeight: 600,
    containerHeight: 'auto',
    startIndex: 0,
    visibleCount: 25,
    overscan: 10
  })

  const isLargeDataset = computed(() => renderedRows.value.length > largeDatasetThreshold)

  const getMinimumTableWidth = () => {
    return getPivotMinimumTableWidth({
      selectable: isSelectableEnabled(),
      rowFieldCount: rowFields.value.length,
      leafColumnCount: leafColumnNodes.value.length,
      viewportWidth: tableContainerRef.value?.clientWidth || 1000,
      selectColumnWidth: SELECT_COL_WIDTH,
      indexColumnWidth: INDEX_COL_WIDTH,
      rowHeaderWidth: ROW_HEADER_WIDTH,
      dataColumnWidth: DATA_COL_WIDTH
    })
  }

  const updateTableWidth = () => {
    const dataTable = tableContainerRef.value?.querySelector('.data-table') as HTMLElement | null
    tableWidth.value = Math.max(dataTable?.scrollWidth || 0, getMinimumTableWidth())
  }

  const offsetY = computed(() => {
    if (!virtualScrollConfig.enabled) return 0
    return virtualScrollConfig.startIndex * virtualScrollConfig.rowHeight
  })

  const visibleRows = computed(() => {
    const allRows = renderedRows.value

    if (!virtualScrollConfig.enabled || !isLargeDataset.value) {
      return allRows
    }

    const { startIndex, visibleCount, overscan } = virtualScrollConfig
    const maxStartIndex = Math.max(0, allRows.length - 1)
    const start = Math.min(Math.max(0, startIndex - overscan), maxStartIndex)
    const end = Math.min(allRows.length, startIndex + visibleCount + overscan)

    return allRows.slice(start, end)
  })

  const totalHeight = computed(() => renderedRows.value.length * virtualScrollConfig.rowHeight)

  const handleTableScroll = (event: Event) => {
    const target = event.target as HTMLElement
    const scrollTop = target.scrollTop
    const scrollLeft = target.scrollLeft

    if (!isSyncingScroll && headerWrapperRef.value) {
      isSyncingScroll = true
      headerWrapperRef.value.scrollLeft = scrollLeft
      isSyncingScroll = false
    }

    if (!virtualScrollConfig.enabled) return

    const maxStartIndex = Math.max(0, renderedRows.value.length - virtualScrollConfig.visibleCount)
    const startIndex = Math.min(Math.max(0, Math.floor(scrollTop / virtualScrollConfig.rowHeight)), maxStartIndex)
    const visibleCount = Math.ceil(virtualScrollConfig.viewportHeight / virtualScrollConfig.rowHeight)

    virtualScrollConfig.startIndex = startIndex
    virtualScrollConfig.visibleCount = visibleCount
  }

  const handleHeaderScroll = (event: Event) => {
    const target = event.target as HTMLElement
    const scrollLeft = target.scrollLeft

    if (!isSyncingScroll && tableContainerRef.value) {
      isSyncingScroll = true
      tableContainerRef.value.scrollLeft = scrollLeft
      isSyncingScroll = false
    }
  }

  const initVirtualScroll = () => {
    virtualScrollConfig.enabled = isLargeDataset.value

    if (virtualScrollConfig.enabled) {
      const container = tableContainerRef.value
      if (container) {
        virtualScrollConfig.viewportHeight = container.clientHeight || 600
        virtualScrollConfig.visibleCount = Math.ceil(virtualScrollConfig.viewportHeight / virtualScrollConfig.rowHeight)
      }
    }

    window.setTimeout(updateTableWidth, 50)
  }

  const resetViewport = async (afterDomUpdate: () => Promise<void>) => {
    virtualScrollConfig.startIndex = 0
    await afterDomUpdate()

    if (tableContainerRef.value) {
      tableContainerRef.value.scrollTop = 0
    }
    if (headerWrapperRef.value) {
      headerWrapperRef.value.scrollLeft = 0
    }

    initVirtualScroll()
  }

  return {
    tableContainerRef,
    headerWrapperRef,
    virtualScrollConfig,
    tableWidth,
    offsetY,
    visibleRows,
    totalHeight,
    handleTableScroll,
    handleHeaderScroll,
    initVirtualScroll,
    resetViewport
  }
}
