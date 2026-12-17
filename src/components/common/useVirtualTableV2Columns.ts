import { computed, h, type Ref, type Slots } from 'vue'
import { CaretBottom, CaretTop } from '@element-plus/icons-vue'
import { TableV2SortOrder } from 'element-plus'
import type { ColumnDef } from '@/composables/useColumnResize'
import { useAppStore } from '@/stores/app'
import { maskFieldValue } from '../../../electron/common/sensitiveMask'

interface UseVirtualTableV2ColumnsOptions {
  showSelection: Ref<boolean>
  showIndex: Ref<boolean>
  localColumns: Ref<ColumnDef[]>
  sortBy: Ref<{ key: string; order: TableV2SortOrder }>
  allFilteredSelected: Ref<boolean>
  selection: Ref<Set<any>>
  isAllSelected: Ref<boolean>
  isSelectionIndeterminate: Ref<boolean>
  slots: Slots
  getRowKey: (row: any) => any
  toggleRowSelection: (rowData: any, checked: boolean) => void
  toggleAllSelection: () => void
  handleSort: (payload: { key: any; order: TableV2SortOrder }) => void
  handleColumnResize: (event: MouseEvent, column: ColumnDef) => void
  handleCellContextmenu: (rowData: any, column: ColumnDef, event: MouseEvent) => void
}

export function useVirtualTableV2Columns({
  showSelection,
  showIndex,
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
  handleCellContextmenu
}: UseVirtualTableV2ColumnsOptions) {
  const appStore = useAppStore()
  return computed(() => {
    const cols: any[] = []

    if (showSelection.value) {
      cols.push({
        key: 'selection',
        width: 50,
        align: 'center',
        fixed: true,
        cellRenderer: ({ rowData }: any) => h('div', { class: 'selection-cell' }, [
          h('input', {
            type: 'checkbox',
            checked: allFilteredSelected.value || selection.value.has(getRowKey(rowData)),
            onChange: (event: any) => toggleRowSelection(rowData, event.target.checked)
          })
        ]),
        headerCellRenderer: () => h('div', { class: 'selection-cell' }, [
          h('input', {
            type: 'checkbox',
            checked: isAllSelected.value,
            indeterminate: isSelectionIndeterminate.value,
            onChange: () => toggleAllSelection()
          })
        ])
      })
    }

    if (showIndex.value) {
      cols.push({
        key: 'index',
        title: '#',
        width: 60,
        align: 'center',
        fixed: true,
        cellRenderer: ({ rowIndex }: any) => rowIndex + 1
      })
    }

    localColumns.value.filter((column) => column.visible).forEach((column) => {
      cols.push({
        key: column.key,
        dataKey: column.key,
        title: column.label,
        width: column.width || 150,
        minWidth: column.minWidth || 100,
        maxWidth: 500,
        sortable: false,
        headerCellRenderer: () => {
          const isSorted = sortBy.value.key === column.key
          const sortOrder = isSorted ? sortBy.value.order : null
          const toggleSort = () => {
            if (column.sortable === false) return
            let nextOrder = TableV2SortOrder.ASC
            if (isSorted) {
              nextOrder = sortOrder === TableV2SortOrder.ASC
                ? TableV2SortOrder.DESC
                : TableV2SortOrder.ASC
            }
            handleSort({ key: column.key, order: nextOrder })
          }

          return h('div', {
            class: 'custom-header-cell',
            onClick: toggleSort
          }, [
            h('div', {
              class: 'vdt-header-main'
            }, [
              h('span', {
                class: 'vdt-header-title'
              }, column.label),
              column.sortable !== false ? h('div', {
                class: 'vdt-sort-control'
              }, [
                h(CaretTop, {
                  class: [
                    'vdt-sort-icon',
                    'vdt-sort-icon--top',
                    { 'is-active': sortOrder === TableV2SortOrder.ASC }
                  ]
                }),
                h(CaretBottom, {
                  class: [
                    'vdt-sort-icon',
                    'vdt-sort-icon--bottom',
                    { 'is-active': sortOrder === TableV2SortOrder.DESC }
                  ]
                })
              ]) : null
            ]),
            h('div', {
              class: 'resize-handle',
              onMousedown: (event: MouseEvent) => handleColumnResize(event, column),
              onClick: (event: MouseEvent) => event.stopPropagation()
            }, [
              h('div', {
                class: 'vdt-resize-handle-line'
              })
            ])
          ])
        },
        cellRenderer: ({ rowData }: any) => {
          const slot = slots.column
          if (slot) {
            return h('div', {
              class: 'vdt-cell-context-target',
              onContextmenu: (event: MouseEvent) => handleCellContextmenu(rowData, column, event)
            }, slot({ row: rowData, col: column }))
          }

          // 脱敏显示只改单元格文字，复制、钻取仍用原值（审查报告 M-13）
          const rawValue = rowData[column.key]
          const content = String((appStore.maskSensitiveDisplay ? maskFieldValue(column.key, rawValue) : rawValue) ?? '')
          return h('div', {
            class: 'vdt-cell-context-target',
            title: content,
            onContextmenu: (event: MouseEvent) => handleCellContextmenu(rowData, column, event)
          }, [
            h('span', { class: 'vdt-cell-text' }, content)
          ])
        }
      })
    })

    return cols
  })
}
