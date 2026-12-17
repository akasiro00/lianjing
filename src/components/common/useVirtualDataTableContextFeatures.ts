import { computed, inject, type ComputedRef, type Ref } from 'vue'
import { useRoute } from 'vue-router'

import type { ColumnDef } from '@/composables/useColumnResize'
import { useVirtualTableContextMenu } from './useVirtualTableContextMenu'
import type { VirtualDataTableEmit, VirtualDataTableProps } from './virtualDataTableProps'

interface UseVirtualDataTableContextFeaturesOptions {
  props: VirtualDataTableProps
  emit: VirtualDataTableEmit
  tableData: ComputedRef<any[]>
  localColumns: Ref<ColumnDef[]>
  allFilteredSelected: Ref<boolean>
  getSelectedRowsInLoadedData: () => any[]
}

export function useVirtualDataTableContextFeatures({
  props,
  emit,
  tableData,
  localColumns,
  allFilteredSelected,
  getSelectedRowsInLoadedData
}: UseVirtualDataTableContextFeaturesOptions) {
  const route = useRoute()
  const effectiveCaseId = computed<string | number>(() => {
    const raw = props.markCaseId || route.query.caseId || ''
    if (Array.isArray(raw)) return raw[0] || ''
    return raw || ''
  })
  const openTab = inject<((id: string, props?: Record<string, any>) => void) | null>('openTab', null)

  return useVirtualTableContextMenu({
    tableName: computed(() => props.tableName),
    enableMarking: computed(() => props.enableMarking),
    caseId: effectiveCaseId,
    data: tableData,
    localColumns,
    allFilteredSelected,
    getSelectedRowsInLoadedData,
    openTab,
    emitRowContextMenu: (rowData, column, event) => emit('row-contextmenu', rowData, column, event),
    emitContextCommand: payload => emit('context-command', payload),
  })
}
