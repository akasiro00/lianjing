import { nextTick, onMounted, onUnmounted, watch, type ComputedRef, type Ref } from 'vue'
import Sortable from 'sortablejs'
import type { ColumnDef } from './types'

interface UseCommonColumnDragOptions {
  tableRef: Ref<any>
  enableColumnDrag: Ref<boolean>
  visibleColumns: ComputedRef<ColumnDef[]>
  localColumns: Ref<ColumnDef[]>
}

export function useCommonColumnDrag(options: UseCommonColumnDragOptions) {
  let sortableInstance: Sortable | null = null

  const destroySortable = () => {
    sortableInstance?.destroy()
    sortableInstance = null
  }

  const moveColumn = (oldIndex: number, newIndex: number) => {
    const visibleColumns = options.visibleColumns.value
    if (oldIndex < 0 || newIndex < 0) return
    if (oldIndex >= visibleColumns.length || newIndex >= visibleColumns.length) return

    const movedItemKey = visibleColumns[oldIndex].key
    const targetItemKey = visibleColumns[newIndex].key
    const configOldIndex = options.localColumns.value.findIndex(column => column.key === movedItemKey)
    const configTargetIndex = options.localColumns.value.findIndex(column => column.key === targetItemKey)

    if (configOldIndex === -1 || configTargetIndex === -1) return

    const [item] = options.localColumns.value.splice(configOldIndex, 1)
    options.localColumns.value.splice(configTargetIndex, 0, item)
  }

  const initSortable = () => {
    destroySortable()
    if (!options.enableColumnDrag.value) return

    const element = options.tableRef.value?.$el.querySelector('.el-table__header-wrapper tr')
    if (!element) return

    sortableInstance = Sortable.create(element, {
      animation: 150,
      draggable: '.draggable-column',
      onEnd: event => {
        const headerCells = Array.from(element.children) as HTMLElement[]
        const firstDraggableIndex = headerCells.findIndex(cell => cell.classList.contains('draggable-column'))
        if (firstDraggableIndex === -1) return

        moveColumn(
          Number(event.oldIndex) - firstDraggableIndex,
          Number(event.newIndex) - firstDraggableIndex,
        )
      },
    })
  }

  const scheduleSortable = () => {
    void nextTick(initSortable)
  }

  onMounted(scheduleSortable)
  watch(() => [options.enableColumnDrag.value, options.visibleColumns.value.length], scheduleSortable)
  onUnmounted(destroySortable)

  return {
    initSortable,
  }
}
