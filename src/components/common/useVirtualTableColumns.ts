import { nextTick, ref, watch, type Ref } from 'vue'
import Sortable from 'sortablejs'
import { useColumnResize, type ColumnDef } from '@/composables/useColumnResize'

interface UseVirtualTableColumnsOptions {
  columns: Ref<ColumnDef[]>
  data: Ref<any[]>
  emitColumnsChange: (columns: ColumnDef[]) => void
}

const cloneColumns = (columns: ColumnDef[]) => {
  return JSON.parse(JSON.stringify(columns)).map((column: ColumnDef) => ({
    ...column,
    visible: column.visible !== false
  }))
}

const getColumnKeys = (columns: ColumnDef[]) => JSON.stringify(columns.map((column) => column.key))

export function useVirtualTableColumns({
  columns,
  data,
  emitColumnsChange
}: UseVirtualTableColumnsOptions) {
  const tableId = Math.random().toString(36).substring(2, 9)
  const localColumns = ref<ColumnDef[]>([])
  const checkAll = ref(false)
  const isIndeterminate = ref(false)
  const { calculateSmartWidths, handleColumnResize } = useColumnResize(localColumns)

  const initSortable = () => {
    nextTick(() => {
      const popoverClass = `column-setting-popover-${tableId}`
      const element = document.querySelector(`.${popoverClass} .column-settings-list`) as HTMLElement | null
      if (!element) return

      Sortable.create(element, {
        handle: '.drag-handle',
        animation: 150,
        onEnd: (event: any) => {
          const { oldIndex, newIndex } = event
          if (oldIndex === newIndex) return

          const targetRow = localColumns.value.splice(oldIndex, 1)[0]
          localColumns.value.splice(newIndex, 0, targetRow)
        }
      })
    })
  }

  watch(() => columns.value, (nextColumns) => {
    const shouldResetColumns = localColumns.value.length === 0 || getColumnKeys(nextColumns) !== getColumnKeys(localColumns.value)
    if (!shouldResetColumns) return

    localColumns.value = cloneColumns(nextColumns)
    nextTick(() => calculateSmartWidths(data.value))
  }, { immediate: true, deep: true })

  watch(() => data.value, (nextData) => {
    if (nextData && nextData.length > 0) {
      nextTick(() => calculateSmartWidths(nextData))
    }
  }, { immediate: true })

  watch(() => localColumns.value, (cols) => {
    const checkedCount = cols.filter((column) => column.visible).length
    checkAll.value = checkedCount === cols.length && cols.length > 0
    isIndeterminate.value = checkedCount > 0 && checkedCount < cols.length
    emitColumnsChange(cols)
  }, { deep: true })

  const handleCheckAllChange = (value: unknown) => {
    localColumns.value.forEach((column) => {
      column.visible = Boolean(value)
    })
    isIndeterminate.value = false
  }

  const handleColumnVisibleChange = (key: string, visible: boolean) => {
    const column = localColumns.value.find((item) => item.key === key)
    if (column) {
      column.visible = visible
    }
  }

  return {
    tableId,
    localColumns,
    checkAll,
    isIndeterminate,
    handleColumnResize,
    initSortable,
    handleCheckAllChange,
    handleColumnVisibleChange
  }
}
