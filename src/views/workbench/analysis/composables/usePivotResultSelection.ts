import { computed, ref } from 'vue'
import { getPivotCellKey } from '../utils/pivotResultTable'

interface RefLike<T> {
  value: T
}

export interface PivotSelectionCell {
  rowKey: string
  colKey: string
  label: string
}

interface UsePivotResultSelectionOptions {
  isSelectableEnabled: () => boolean
  renderedRows: RefLike<any[]>
  leafColumnNodes: RefLike<any[]>
  hasData: (row: any, col: any) => boolean
  onSelectionChange: (cells: PivotSelectionCell[]) => void
}

export const usePivotResultSelection = ({
  isSelectableEnabled,
  renderedRows,
  leafColumnNodes,
  hasData,
  onSelectionChange
}: UsePivotResultSelectionOptions) => {
  const selectedCellKeys = ref<Set<string>>(new Set())
  const isRowDragging = ref(false)
  const rowDragMoved = ref(false)
  const rowDragMode = ref<'select' | 'deselect'>('select')
  const rowDragStartKey = ref('')

  const getSelectableCellKey = getPivotCellKey

  const isSelectableCell = (row: any, col: any) => {
    return hasData(row, col) && row.key !== '__GRAND_TOTAL__' && col.colKey !== '__GRAND_TOTAL__'
  }

  const makeCellInfo = (row: any, col: any): PivotSelectionCell => ({
    rowKey: row.key,
    colKey: col.colKey,
    label: `${row.labels.join('/')} - ${col.valueLabel}`
  })

  const getSelectableKeysForRow = (row: any) => {
    if (!row || row.key === '__GRAND_TOTAL__') return []
    return Array.from(new Set(
      leafColumnNodes.value
        .filter((col) => isSelectableCell(row, col))
        .map((col) => getSelectableCellKey(row.key, col.colKey))
    ))
  }

  const selectableRows = computed(() => renderedRows.value.filter((row) => getSelectableKeysForRow(row).length > 0))

  const isSelectableRow = (row: any) => getSelectableKeysForRow(row).length > 0

  const isRowSelected = (row: any) => {
    const keys = getSelectableKeysForRow(row)
    return keys.length > 0 && keys.every((key) => selectedCellKeys.value.has(key))
  }

  const isRowSelectionPartial = (row: any) => {
    const keys = getSelectableKeysForRow(row)
    const count = keys.filter((key) => selectedCellKeys.value.has(key)).length
    return count > 0 && count < keys.length
  }

  const isRowSelectionActive = (row: any) => {
    return isRowSelected(row) || isRowSelectionPartial(row)
  }

  const isAllRowsSelected = computed(() => {
    if (selectableRows.value.length === 0) return false
    return selectableRows.value.every((row) => isRowSelected(row))
  })

  const isRowSelectionIndeterminate = computed(() => {
    if (selectableRows.value.length === 0) return false
    const selectedCount = selectableRows.value.filter((row) => isRowSelected(row) || isRowSelectionPartial(row)).length
    return selectedCount > 0 && selectedCount < selectableRows.value.length
  })

  const isCellSelected = (row: any, col: any) => {
    return selectedCellKeys.value.has(getSelectableCellKey(row.key, col.colKey))
  }

  const emitSelectionChange = () => {
    const cells = Array.from(selectedCellKeys.value)
      .map((key) => {
        const [rowKey, colKey] = JSON.parse(key)
        const row = renderedRows.value.find((item) => item.key === rowKey)
        const col = leafColumnNodes.value.find((item) => item.colKey === colKey && item.type === 'data')
        if (!row || !col) {
          return { rowKey, colKey, label: `${rowKey} - ${colKey}` }
        }
        return makeCellInfo(row, col)
      })

    onSelectionChange(cells)
  }

  const toggleRowSelection = (row: any, checked: boolean) => {
    const keys = getSelectableKeysForRow(row)
    if (keys.length === 0) return
    const next = new Set(selectedCellKeys.value)
    keys.forEach((key) => {
      if (checked) next.add(key)
      else next.delete(key)
    })

    selectedCellKeys.value = next
    emitSelectionChange()
  }

  const selectSingleRow = (row: any) => {
    const keys = getSelectableKeysForRow(row)
    if (keys.length === 0) return
    selectedCellKeys.value = new Set(keys)
    emitSelectionChange()
  }

  const applyRowDragSelection = (row: any) => {
    const keys = getSelectableKeysForRow(row)
    if (keys.length === 0) return

    const next = new Set(selectedCellKeys.value)
    keys.forEach((key) => {
      if (rowDragMode.value === 'select') next.add(key)
      else next.delete(key)
    })
    selectedCellKeys.value = next
    emitSelectionChange()
  }

  const handlePivotRowMouseDown = (row: any, event: MouseEvent) => {
    if (!isSelectableEnabled() || event.button !== 0 || !isSelectableRow(row)) return
    const target = event.target as HTMLElement
    if (target.closest('input, button, a')) return

    event.preventDefault()
    rowDragStartKey.value = row.key
    rowDragMoved.value = false
    rowDragMode.value = 'select'
    isRowDragging.value = true
    applyRowDragSelection(row)
  }

  const handlePivotRowMouseEnter = (row: any) => {
    if (!isRowDragging.value || !isSelectableRow(row)) return
    if (row.key !== rowDragStartKey.value) rowDragMoved.value = true
    applyRowDragSelection(row)
  }

  const handlePivotRowClick = (row: any, event: MouseEvent) => {
    if (!isSelectableEnabled() || !isSelectableRow(row)) return
    const target = event.target as HTMLElement
    if (target.closest('input, button, a')) return
    if (rowDragMoved.value) {
      rowDragMoved.value = false
      return
    }
    selectSingleRow(row)
  }

  const finishRowDragSelection = () => {
    isRowDragging.value = false
    rowDragStartKey.value = ''
  }

  const handleRowCheckboxChange = (row: any, event: Event) => {
    const target = event.target as HTMLInputElement
    toggleRowSelection(row, target.checked)
  }

  const toggleAllRowsSelection = (checked: boolean) => {
    const next = new Set(selectedCellKeys.value)
    selectableRows.value.forEach((row) => {
      getSelectableKeysForRow(row).forEach((key) => {
        if (checked) next.add(key)
        else next.delete(key)
      })
    })

    selectedCellKeys.value = next
    emitSelectionChange()
  }

  const handleAllRowsCheckboxChange = (event: Event) => {
    const target = event.target as HTMLInputElement
    toggleAllRowsSelection(target.checked)
  }

  const clearCellSelection = () => {
    selectedCellKeys.value = new Set()
    emitSelectionChange()
  }

  return {
    rowDragMoved,
    isCellSelected,
    isSelectableRow,
    isRowSelected,
    isRowSelectionPartial,
    isRowSelectionActive,
    isAllRowsSelected,
    isRowSelectionIndeterminate,
    selectSingleRow,
    handlePivotRowMouseDown,
    handlePivotRowMouseEnter,
    handlePivotRowClick,
    handleRowCheckboxChange,
    handleAllRowsCheckboxChange,
    finishRowDragSelection,
    clearCellSelection
  }
}
