import { computed, ref, watch, type Ref } from 'vue'
import type { ColumnDef } from './types'

interface UseCommonDataTableColumnsOptions {
  columns: Ref<ColumnDef[]>
  emitColumnsChange: (columns: ColumnDef[]) => void
}

const cloneColumns = (columns: ColumnDef[]) =>
  columns.map(column => ({
    ...column,
    visible: column.visible !== false,
  }))

const getColumnKeys = (columns: ColumnDef[]) => columns.map(column => column.key).join('|')

export function useCommonDataTableColumns(options: UseCommonDataTableColumnsOptions) {
  const localColumns = ref<ColumnDef[]>([])
  const checkAll = ref(false)
  const isIndeterminate = ref(false)

  const visibleColumns = computed(() => localColumns.value.filter(column => column.visible))

  watch(options.columns, columns => {
    const nextKeys = getColumnKeys(columns)
    const currentKeys = getColumnKeys(localColumns.value)

    if (localColumns.value.length === 0 || nextKeys !== currentKeys) {
      localColumns.value = cloneColumns(columns)
    }
  }, { immediate: true, deep: true })

  watch(localColumns, columns => {
    const checkedCount = columns.filter(column => column.visible).length
    checkAll.value = checkedCount === columns.length && columns.length > 0
    isIndeterminate.value = checkedCount > 0 && checkedCount < columns.length
    options.emitColumnsChange(columns)
  }, { deep: true })

  const handleCheckAllChange = (value: unknown) => {
    const checked = Boolean(value)
    localColumns.value.forEach(column => {
      column.visible = checked
    })
    isIndeterminate.value = false
  }

  const handleColumnVisibleChange = (key: string, visible: boolean) => {
    const column = localColumns.value.find(item => item.key === key)
    if (column) {
      column.visible = visible
    }
  }

  return {
    localColumns,
    visibleColumns,
    checkAll,
    isIndeterminate,
    handleCheckAllChange,
    handleColumnVisibleChange,
  }
}
