import { computed, ref, type ComputedRef, type Ref } from 'vue'

import type { ColumnDef } from '@/composables/useColumnResize'
import { useMarks } from '@/composables/useMarks'
import { getContextRowId } from './virtualDataTableContextUtils'
import { useVirtualTableContextCommands } from './useVirtualTableContextCommands'

type OpenTabFn = (id: string, props?: Record<string, any>) => void

export interface VirtualTableContextMenuOptions {
  tableName: ComputedRef<string>
  enableMarking: ComputedRef<boolean>
  caseId: ComputedRef<string | number>
  data: ComputedRef<any[]>
  localColumns: Ref<ColumnDef[]>
  allFilteredSelected: Ref<boolean>
  getSelectedRowsInLoadedData: () => any[]
  openTab: OpenTabFn | null
  emitRowContextMenu: (rowData: any, column: ColumnDef | null, event: MouseEvent) => void
  emitContextCommand: (payload: Record<string, any>) => void
}

export function useVirtualTableContextMenu(options: VirtualTableContextMenuOptions) {
  const { markMap, setMark } = useMarks(options.caseId.value as string, options.tableName.value)

  const contextMenuVisible = ref(false)
  const contextMenuX = ref(0)
  const contextMenuY = ref(0)
  const currentRowId = ref<string | number>('')
  const currentRowData = ref<any>(null)
  const currentColumn = ref<ColumnDef | null>(null)
  const currentCellKey = ref('')
  const currentCellLabel = ref('')
  const currentCellValue = ref<any>('')
  const currentCellRowId = ref('')

  const canUseMarking = computed(() => Boolean(
    options.enableMarking.value &&
    options.tableName.value &&
    options.caseId.value
  ))

  const showBankContextActions = computed(() => {
    if (options.tableName.value === 'bank') return true
    const row = currentRowData.value || {}
    return Boolean(row.card_number || row.account || row.opponent_account || row.opponent_card_number)
  })

  const getActiveContextRows = () => {
    if (options.allFilteredSelected.value && options.data.value.length > 0) return [...options.data.value]
    const selectedRows = options.getSelectedRowsInLoadedData()
    if (selectedRows.length > 0) return selectedRows
    return currentRowData.value ? [currentRowData.value] : []
  }

  const activeContextRows = computed(() => getActiveContextRows())
  const currentCellInfo = computed(() => ({
    key: currentCellKey.value,
    label: currentCellLabel.value,
    value: currentCellValue.value
  }))

  const closeContextMenu = () => {
    contextMenuVisible.value = false
  }

  const getCopyColumns = () => {
    return options.localColumns.value.filter((column: any) => column.visible !== false)
  }

  const {
    handleMarkSelect,
    handleContextCommand
  } = useVirtualTableContextCommands({
    options,
    currentRowId,
    currentRowData,
    currentColumn,
    currentCellValue,
    currentCellInfo,
    canUseMarking,
    showBankContextActions,
    getActiveContextRows,
    getCopyColumns,
    setMark,
    closeContextMenu
  })

  const setCurrentCell = (rowData: any, column: ColumnDef | null) => {
    currentColumn.value = column
    currentCellKey.value = column?.key || ''
    currentCellLabel.value = column?.label || column?.key || ''
    currentCellValue.value = column ? rowData?.[column.key] : ''
    currentCellRowId.value = String(getContextRowId(rowData))
  }

  const ensureFallbackCell = (rowData: any) => {
    if (currentCellKey.value && currentCellRowId.value === String(getContextRowId(rowData))) return
    const firstVisibleColumn = options.localColumns.value.find((column: any) => column.visible !== false)
    setCurrentCell(rowData, firstVisibleColumn || null)
  }

  const handleCellContextmenu = (rowData: any, column: ColumnDef, _event?: MouseEvent) => {
    setCurrentCell(rowData, column)
  }

  const handleRowContextmenu = (params: any) => {
    const { rowData, event } = params
    event.preventDefault()

    currentRowId.value = getContextRowId(rowData)
    currentRowData.value = rowData
    ensureFallbackCell(rowData)
    contextMenuX.value = event.clientX
    contextMenuY.value = event.clientY
    contextMenuVisible.value = true

    options.emitRowContextMenu(rowData, currentColumn.value, event)
  }

  return {
    markMap,
    contextMenuVisible,
    contextMenuX,
    contextMenuY,
    currentRowId,
    currentRowData,
    currentColumn,
    currentCellKey,
    currentCellInfo,
    activeContextRows,
    canUseMarking,
    showBankContextActions,
    closeContextMenu,
    handleCellContextmenu,
    handleRowContextmenu,
    handleMarkSelect,
    handleContextCommand
  }
}
