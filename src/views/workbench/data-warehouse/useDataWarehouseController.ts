import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { dataTypes, dataTypeIcons } from '@/utils/fields'
import { getSingleQueryValue } from '@/utils/routeQuery'
import { dataWarehouseFilterDimensions } from './config'
import { useDataWarehouseActions } from './useDataWarehouseActions'
import { useDataWarehouseColumns } from './useDataWarehouseColumns'
import { useDataWarehouseFilters } from './useDataWarehouseFilters'
import { useDataWarehouseQuery } from './useDataWarehouseQuery'

export interface DataWarehouseProps {
  dataType?: string
  globalSearch?: string
}

type OpenTab = (tabName: string, params?: unknown) => void

export function useDataWarehouseController(
  props: Readonly<DataWarehouseProps>,
  openTab?: OpenTab,
) {
  const route = useRoute()
  const currentCaseId = computed(() => getSingleQueryValue(route.query.caseId))
  const currentDataType = ref('bank')

  const sidebarItems = computed(() => Object.keys(dataTypes).map(type => ({
    type,
    label: dataTypes[type],
    icon: dataTypeIcons[type],
  })))

  let reloadWarehouseData: () => Promise<void> = async () => {}
  const filters = useDataWarehouseFilters({
    caseId: currentCaseId,
    currentDataType,
    reloadFromFirstPage: () => reloadWarehouseData(),
  })

  const query = useDataWarehouseQuery({
    caseId: currentCaseId,
    currentDataType,
    filters: filters.activeFilters,
  })
  reloadWarehouseData = query.reloadFromFirstPage

  const { columnConfig, initColumns, saveColumnConfig } = useDataWarehouseColumns(
    currentDataType,
    query.rows,
  )

  const actions = useDataWarehouseActions({
    caseId: currentCaseId,
    currentDataType,
    selectedRows: query.selectedRows,
    loading: query.loading,
    reloadData: query.loadData,
  })

  const handleTypeSelect = (type: string) => {
    if (!dataTypes[type]) return

    currentDataType.value = type
    query.searchKeyword.value = ''
    filters.resetFilters()
    void query.reloadFromFirstPage()
  }

  const handleTraceTransaction = (row: any, close?: () => void) => {
    if (openTab && row) {
      openTab('transaction-trace', {
        rootTransaction: row,
        caseId: currentCaseId.value,
      })
    }
    close?.()
  }

  watch(query.rows, () => {
    initColumns()
  })

  watch(columnConfig, () => {
    saveColumnConfig()
  }, { deep: true })

  watch(() => props.dataType, value => {
    if (!value || !dataTypes[value]) return

    currentDataType.value = value
    void query.reloadFromFirstPage()
  })

  watch(() => props.globalSearch, value => {
    if (!value) return

    query.searchKeyword.value = value
    void query.reloadFromFirstPage()
  })

  onMounted(() => {
    const initialType = props.dataType || getSingleQueryValue(route.query.dataType)
    const initialSearch = props.globalSearch || getSingleQueryValue(route.query.globalSearch)

    if (initialType && dataTypes[initialType]) {
      currentDataType.value = initialType
    }
    if (initialSearch) {
      query.searchKeyword.value = initialSearch
    }

    void query.loadData()
  })

  return {
    currentCaseId,
    currentDataType,
    sidebarItems,
    filterDimensions: dataWarehouseFilterDimensions,
    columnConfig,
    ...filters,
    ...query,
    ...actions,
    handleTypeSelect,
    handleTraceTransaction,
  }
}
