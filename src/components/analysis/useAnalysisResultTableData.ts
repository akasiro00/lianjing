import { computed, ref, watch } from 'vue'

import {
  buildAnalysisTableColumns,
  filterAnalysisRows,
  formatAnalysisTableValue,
  normalizeAnalysisResultData,
  normalizeServerRows,
  sortAnalysisRows
} from './analysisResultTableDataUtils'

export function useAnalysisResultTableData(props: any) {
  const currentPage = ref(1)
  const pageSize = ref(50)
  const serverData = ref<any[]>([])
  const serverTotal = ref(0)
  const loading = ref(false)
  const searchKeyword = ref('')
  const sortProp = ref('')
  const sortOrder = ref('')

  const tableData = computed(() => {
    if (props.reportId) return serverData.value || []
    return normalizeAnalysisResultData(props.data)
  })

  const hasError = computed(() => {
    if (props.reportId) return false
    const data = tableData.value
    return Array.isArray(data) && data.length === 1 && data[0] && data[0].error
  })

  const errorMessage = computed(() => hasError.value ? tableData.value[0].error : '')

  const filteredData = computed(() => {
    const source = tableData.value
    if (!source || !Array.isArray(source)) return []

    const filtered = filterAnalysisRows(source, searchKeyword.value)
    return sortAnalysisRows(filtered, sortProp.value, sortOrder.value)
  })

  const total = computed(() => props.reportId ? serverTotal.value : filteredData.value.length)

  const loadServerData = async () => {
    if (!props.reportId || !props.caseId) return

    loading.value = true
    try {
      if (!window.electronAPI) return

      const res = await window.electronAPI.analysis.getPagedResults(
        props.caseId,
        props.reportId,
        currentPage.value,
        pageSize.value,
        sortProp.value,
        sortOrder.value === 'ascending' ? 'asc' : (sortOrder.value === 'descending' ? 'desc' : undefined),
        searchKeyword.value
      )

      if (!res || !res.success) {
        console.error('[AnalysisResultTable] Failed to load data:', res?.message)
        serverData.value = []
        serverTotal.value = 0
        return
      }

      const normalized = normalizeServerRows(res.data || [], res.total || 0)
      serverData.value = normalized.data
      serverTotal.value = normalized.total
    } catch (error) {
      console.error('Failed to load analysis page', error)
    } finally {
      loading.value = false
    }
  }

  const handleSearch = (keyword: string) => {
    searchKeyword.value = keyword
    currentPage.value = 1
    if (props.reportId) {
      loadServerData()
    }
  }

  const handleSortChange = ({ prop, order }: { prop: string; order: string }) => {
    sortProp.value = prop
    sortOrder.value = order
    if (props.reportId) {
      currentPage.value = 1
      loadServerData()
    }
  }

  const paginatedData = computed(() => {
    if (props.reportId) return serverData.value || []

    const filtered = filteredData.value
    if (!filtered || !Array.isArray(filtered)) return []

    const start = (currentPage.value - 1) * pageSize.value
    const end = start + pageSize.value
    return filtered.slice(start, end)
  })

  const tableColumns = computed(() => buildAnalysisTableColumns(tableData.value, props.meta))

  const exportOptions = computed(() => {
    if (props.reportId) {
      return {
        caseId: props.caseId,
        dataType: 'analysis_result',
        reportId: props.reportId,
        columns: tableColumns.value
      }
    }

    return {}
  })

  watch(() => props.reportId, () => {
    if (props.reportId) {
      currentPage.value = 1
      loadServerData()
    }
  }, { immediate: true })

  watch([currentPage, pageSize], () => {
    if (props.reportId) {
      loadServerData()
    }
  })

  watch(() => props.data, () => {
    if (!props.reportId) currentPage.value = 1
  }, { deep: false })

  return {
    currentPage,
    pageSize,
    loading,
    tableData,
    hasError,
    errorMessage,
    paginatedData,
    tableColumns,
    total,
    exportOptions,
    formatValue: formatAnalysisTableValue,
    handleSearch,
    handleSortChange,
    loadServerData
  }
}
