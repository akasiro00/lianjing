import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue'
import Sortable from 'sortablejs'

interface UseSchemaFieldSortingOptions {
  selectedTable: Ref<any | null>
  onOrderChange: () => Promise<void> | void
}

export function useSchemaFieldSorting({
  selectedTable,
  onOrderChange
}: UseSchemaFieldSortingOptions) {
  let sortableInstance: Sortable | null = null

  const destroySortable = () => {
    sortableInstance?.destroy()
    sortableInstance = null
  }

  const initSortable = () => {
    destroySortable()

    const el = document.querySelector('.field-detail-card .el-table__body-wrapper tbody') as HTMLElement | null
    if (!el || !selectedTable.value) return

    sortableInstance = Sortable.create(el, {
      handle: '.drag-handle',
      animation: 150,
      onEnd: async (evt) => {
        const { oldIndex, newIndex } = evt
        if (oldIndex == null || newIndex == null || oldIndex === newIndex || !selectedTable.value) {
          return
        }

        const fields = selectedTable.value.fields || []
        const [targetRow] = fields.splice(oldIndex, 1)
        if (!targetRow) return

        fields.splice(newIndex, 0, targetRow)
        await onOrderChange()
      }
    })
  }

  watch(selectedTable, async (newVal) => {
    destroySortable()
    if (!newVal) return

    await nextTick()
    initSortable()
  })

  onBeforeUnmount(destroySortable)

  return {
    initSortable,
    destroySortable
  }
}
