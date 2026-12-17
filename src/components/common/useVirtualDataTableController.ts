import { computed, toRef, watch, type Slots } from 'vue'
import { useRoute } from 'vue-router'
import { useFavoriteMap } from '@/composables/useDataFavorites'
import { useVirtualTableColumns } from './useVirtualTableColumns'
import { useVirtualDataTableContextFeatures } from './useVirtualDataTableContextFeatures'
import { useVirtualTableDataState } from './useVirtualTableDataState'
import { useVirtualTableExport } from './useVirtualTableExport'
import { useVirtualTableRowPresentation } from './useVirtualTableRowPresentation'
import { useVirtualTableSelection } from './useVirtualTableSelection'
import { useVirtualTableV2Columns } from './useVirtualTableV2Columns'
import { getVirtualRowIdentity } from './virtualTableRowIdentity'
import type { VirtualDataTableEmit, VirtualDataTableProps } from './virtualDataTableProps'

export function useVirtualDataTableController(
  props: VirtualDataTableProps,
  emit: VirtualDataTableEmit,
  slots: Slots,
) {
  const route = useRoute()
  const tableData = computed(() => props.data as any[])

  const {
    internalSearchKeyword,
    internalCurrentPage,
    internalPageSize,
    sortBy,
    paginatedData,
    handleSort,
    handleSearch,
    handleInputDebounced,
    handlePageSizeChange,
    handlePageChange,
  } = useVirtualTableDataState({
    data: tableData,
    total: toRef(props, 'total'),
    currentPage: toRef(props, 'currentPage'),
    pageSize: toRef(props, 'pageSize'),
    searchValue: toRef(props, 'searchValue'),
    serverPagination: toRef(props, 'serverPagination'),
    emit,
  })

  const {
    tableId,
    localColumns,
    checkAll,
    isIndeterminate,
    handleColumnResize,
    initSortable,
    handleCheckAllChange,
    handleColumnVisibleChange,
  } = useVirtualTableColumns({
    columns: toRef(props, 'columns'),
    data: tableData,
    emitColumnsChange: columns => emit('update:columns', columns),
  })

  const { exporting, handleExport } = useVirtualTableExport({
    exportOptions: computed(() => props.exportOptions as Record<string, any>),
    data: tableData,
    localColumns,
  })

  const {
    selection,
    allFilteredSelected,
    isRangeSelecting,
    rangeAnchorIndex,
    rangeCurrentIndex,
    isAllSelected,
    isSelectionIndeterminate,
    getRowKey,
    toggleAllSelection,
    toggleRowSelection,
    handleTableRowMouseDown,
    handleTableRowMouseEnter,
    handleTableRowClick,
    getSelectedRowsInLoadedData,
    resetSelectionForPageData,
    resetSelectionScope,
  } = useVirtualTableSelection({
    data: tableData,
    paginatedData,
    total: computed(() => props.total),
    showSelection: computed(() => props.showSelection),
    serverPagination: computed(() => props.serverPagination),
    selectAllFiltered: computed(() => props.selectAllFiltered),
    emitSelectionChange: (rows, meta) => emit('selection-change', rows, meta),
    emitSelectAllFiltered: checked => emit('select-all-filtered', checked),
  })

  watch(() => paginatedData.value, resetSelectionForPageData)

  watch(() => [
    props.searchValue,
    props.total,
    props.serverPagination,
    props.selectAllFiltered,
  ].join('|'), resetSelectionScope)

  const {
    markMap,
    contextMenuVisible,
    contextMenuX,
    contextMenuY,
    currentRowId,
    currentRowData,
    currentCellKey,
    currentCellInfo,
    activeContextRows,
    canUseMarking,
    showBankContextActions,
    closeContextMenu,
    handleCellContextmenu,
    handleRowContextmenu,
    handleMarkSelect,
    handleContextCommand,
  } = useVirtualDataTableContextFeatures({
    props,
    emit,
    tableData,
    localColumns,
    allFilteredSelected,
    getSelectedRowsInLoadedData
  })

  const effectiveFavoriteCaseId = computed<string | number>(() => {
    const raw = props.favoriteCaseId || props.markCaseId || route.query.caseId || ''
    if (Array.isArray(raw)) return raw[0] || ''
    return raw || ''
  })
  const favoriteTargetTable = computed(() => {
    return props.enableFavorites ? props.tableName : ''
  })
  const currentPageFavoriteIds = computed(() => {
    return paginatedData.value
      .map(row => getVirtualRowIdentity(row))
      .filter(id => id !== undefined && id !== null && String(id).trim())
  })
  const { favoriteMap } = useFavoriteMap(
    effectiveFavoriteCaseId,
    favoriteTargetTable,
    currentPageFavoriteIds,
  )

  const {
    tableRef,
    rowClass,
    rowEventHandlers,
  } = useVirtualTableRowPresentation({
    data: tableData,
    paginatedData,
    highlightId: toRef(props, 'highlightId'),
    showSelection: toRef(props, 'showSelection'),
    selection,
    isRangeSelecting,
    rangeAnchorIndex,
    rangeCurrentIndex,
    markMap,
    currentPage: internalCurrentPage,
    pageSize: internalPageSize,
    getRowKey,
    handleRowContextmenu,
    handleTableRowMouseDown,
    handleTableRowMouseEnter,
    handleTableRowClick,
    favoriteMap,
  })

  const v2Columns = useVirtualTableV2Columns({
    showSelection: toRef(props, 'showSelection'),
    showIndex: toRef(props, 'showIndex'),
    localColumns,
    sortBy,
    allFilteredSelected,
    selection,
    isAllSelected,
    isSelectionIndeterminate,
    slots,
    getRowKey,
    toggleRowSelection,
    toggleAllSelection,
    handleSort,
    handleColumnResize,
    handleCellContextmenu,
  })

  return {
    internalSearchKeyword,
    internalCurrentPage,
    internalPageSize,
    sortBy,
    paginatedData,
    handleSort,
    handleSearch,
    handleInputDebounced,
    handlePageSizeChange,
    handlePageChange,
    tableId,
    localColumns,
    checkAll,
    isIndeterminate,
    initSortable,
    handleCheckAllChange,
    handleColumnVisibleChange,
    exporting,
    handleExport,
    markMap,
    contextMenuVisible,
    contextMenuX,
    contextMenuY,
    currentRowId,
    currentRowData,
    currentCellKey,
    currentCellInfo,
    activeContextRows,
    canUseMarking,
    showBankContextActions,
    closeContextMenu,
    handleMarkSelect,
    handleContextCommand,
    tableRef,
    rowClass,
    rowEventHandlers,
    v2Columns,
  }
}
