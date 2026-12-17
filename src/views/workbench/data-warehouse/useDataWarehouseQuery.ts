import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'
import { normalizeWarehouseRow } from './rowUtils'
import type { DataWarehouseFilterMap } from './useDataWarehouseFilters'

interface UseDataWarehouseQueryOptions {
  caseId: ComputedRef<string | undefined>
  currentDataType: Ref<string>
  filters: ComputedRef<DataWarehouseFilterMap>
}

export function useDataWarehouseQuery({
  caseId,
  currentDataType,
  filters,
}: UseDataWarehouseQueryOptions) {
  const rows = ref<any[]>([])
  const searchKeyword = ref('')
  const loading = ref(false)
  const selectedRows = ref<any[]>([])
  const currentPage = ref(1)
  const pageSize = ref(50)
  const serverTotal = ref(0)
  const sortProp = ref('')
  const sortOrder = ref('')
  let requestSequence = 0

  const total = computed(() => serverTotal.value)
  const pageData = computed(() => rows.value)
  const exportOptions = computed(() => ({
    caseId: caseId.value,
    dataType: currentDataType.value,
    globalSearch: searchKeyword.value,
    filters: filters.value,
  }))

  const loadData = async () => {
    const requestId = ++requestSequence
    loading.value = true
    selectedRows.value = []

    try {
      const activeCaseId = caseId.value
      if (!activeCaseId) throw new Error('未指定案件ID')

      const api = window.electronAPI?.data
      if (!api) throw new Error('数据服务不可用')

      const response = await api.get({
        caseId: activeCaseId,
        dataType: currentDataType.value,
        page: currentPage.value,
        pageSize: pageSize.value,
        globalSearch: searchKeyword.value,
        orderBy: sortProp.value,
        orderDir: getOrderDirection(sortOrder.value),
        filters: filters.value,
      })

      if (requestId !== requestSequence) return

      rows.value = (response.data || []).map(row => normalizeWarehouseRow({ ...row }))
      serverTotal.value = response.total || 0
    } catch (error: any) {
      if (requestId !== requestSequence) return

      logger.error('加载数据失败', error)
      ElMessage.error(`加载数据失败: ${error?.message || String(error)}`)
      rows.value = []
      serverTotal.value = 0
    } finally {
      if (requestId === requestSequence) {
        loading.value = false
      }
    }
  }

  const reloadFromFirstPage = async () => {
    if (currentPage.value !== 1) {
      currentPage.value = 1
      return
    }

    await loadData()
  }

  const handleSearch = (keyword: string) => {
    searchKeyword.value = keyword
    void reloadFromFirstPage()
  }

  const handleSelectionChange = (selection: any[]) => {
    selectedRows.value = selection
  }

  const handleSortChange = ({ prop, order }: { prop: string; order: string }) => {
    sortProp.value = prop
    sortOrder.value = order
    void reloadFromFirstPage()
  }

  watch(currentPage, () => {
    void loadData()
  })

  watch(pageSize, () => {
    void reloadFromFirstPage()
  })

  return {
    rows,
    pageData,
    total,
    searchKeyword,
    loading,
    selectedRows,
    currentPage,
    pageSize,
    sortProp,
    sortOrder,
    exportOptions,
    loadData,
    reloadFromFirstPage,
    handleSearch,
    handleSelectionChange,
    handleSortChange,
  }
}

function getOrderDirection(order: string) {
  if (order === 'ascending') return 'asc'
  if (order === 'descending') return 'desc'
  return undefined
}
