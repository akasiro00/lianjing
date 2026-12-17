import { computed, onMounted, ref, watch, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'
import { cloneForIpc } from '@/utils/ipcPayload'

interface UseBankTransactionDetailOptions {
  caseId: Ref<string | number>
  filters: Ref<Record<string, any> | undefined>
  globalSearch: Ref<string | undefined>
  locateQuery?: Ref<string | undefined>
  focusRow?: Ref<Record<string, any> | null | undefined>
  locateId: Ref<string | number | undefined>
  focusFirstResult: Ref<boolean | undefined>
}

function getRowIdentity(row: any): string | number {
  return row?._result_id ?? row?.id ?? row?.row_index ?? ''
}

function pickBestMatchedCounterpartyRowId(
  candidates: any[],
  focusRow?: Record<string, any> | null
): string | number {
  if (!Array.isArray(candidates) || candidates.length === 0) return ''
  if (!focusRow || candidates.length === 1) return getRowIdentity(candidates[0])

  const targetTime = String(focusRow.transaction_time || '').trim()
  const ownerCard = String(focusRow.card_number || focusRow.account || '').trim()

  let bestRow = candidates[0]
  let bestScore = -1
  for (const row of candidates) {
    let score = 0
    const rowTime = String(row?.transaction_time || '').trim()
    if (targetTime && rowTime === targetTime) score += 4
    else if (targetTime && rowTime.slice(0, 10) === targetTime.slice(0, 10)) score += 1

    const rowOpponent = String(row?.opponent_card_number || row?.opponent_account || '').trim()
    if (ownerCard && rowOpponent === ownerCard) score += 2

    if (score > bestScore) {
      bestScore = score
      bestRow = row
    }
  }
  return getRowIdentity(bestRow)
}

export function useBankTransactionDetail({
  caseId,
  filters,
  globalSearch,
  locateQuery,
  focusRow,
  locateId,
  focusFirstResult,
}: UseBankTransactionDetailOptions) {
  const rows = ref<any[]>([])
  const total = ref(0)
  const currentPage = ref(1)
  const pageSize = ref(50)
  const loading = ref(false)
  const searchKeyword = ref(String(globalSearch.value || ''))
  const sortProp = ref('transaction_time')
  const sortOrder = ref('descending')
  const selectedRows = ref<any[]>([])
  const selectedAllFiltered = ref(false)
  const highlightId = ref<string | number>(locateId.value || '')
  let locatePending = Boolean(String(locateId.value || '').trim())
  let locateQueryPending = Boolean(String(locateQuery?.value || '').trim()) && !locatePending
  let resolvedLocateQueryId: string | number = ''
  let firstResultFocusPending = Boolean(focusFirstResult.value)

  const orderDir = computed(() => {
    if (sortOrder.value === 'ascending') return 'asc'
    if (sortOrder.value === 'descending') return 'desc'
    return undefined
  })

  const exportOptions = computed(() => ({
    caseId: caseId.value,
    dataType: 'bank',
    filters: cloneForIpc(filters.value),
    globalSearch: searchKeyword.value,
    orderBy: sortProp.value || undefined,
    orderDir: orderDir.value,
  }))

  const fetchData = async () => {
    if (!caseId.value || !window.electronAPI?.data?.get) {
      rows.value = []
      total.value = 0
      return
    }

    loading.value = true
    try {
      if (locateQueryPending && locateQuery?.value) {
        locateQueryPending = false
        const probeRes = await window.electronAPI.data.get({
          caseId: caseId.value,
          dataType: 'bank',
          page: 1,
          pageSize: 20,
          filters: cloneForIpc(filters.value),
          globalSearch: String(locateQuery.value).trim(),
          orderBy: sortProp.value || undefined,
          orderDir: orderDir.value,
        })
        if (probeRes?.success !== false && Array.isArray(probeRes?.data) && probeRes.data.length > 0) {
          const matchedId = pickBestMatchedCounterpartyRowId(probeRes.data, focusRow?.value)
          if (matchedId !== '') {
            resolvedLocateQueryId = matchedId
            locatePending = true
          }
        }
      }

      const requestedLocateId = locatePending ? (resolvedLocateQueryId || locateId.value) : undefined
      const response = await window.electronAPI.data.get({
        caseId: caseId.value,
        dataType: 'bank',
        page: currentPage.value,
        pageSize: pageSize.value,
        filters: cloneForIpc(filters.value),
        globalSearch: searchKeyword.value,
        orderBy: sortProp.value || undefined,
        orderDir: orderDir.value,
        ...(requestedLocateId !== undefined && requestedLocateId !== '' ? { locateId: requestedLocateId } : {}),
      })

      if (response?.success === false) {
        throw new Error(response.message || '加载交易流水失败')
      }

      rows.value = Array.isArray(response?.data) ? response.data : []
      total.value = Number(response?.total || 0)
      const responsePage = Number(response?.page)
      if (Number.isInteger(responsePage) && responsePage > 0) currentPage.value = responsePage
      if (requestedLocateId !== undefined && requestedLocateId !== '') {
        highlightId.value = requestedLocateId
        locatePending = false
        resolvedLocateQueryId = ''
      } else if (firstResultFocusPending && rows.value.length > 0) {
        highlightId.value = rows.value[0]?._result_id ?? rows.value[0]?.id ?? rows.value[0]?.row_index ?? ''
        firstResultFocusPending = false
      }
    } catch (error: any) {
      logger.error('[BankTransactionDetail] Failed to load bank rows:', error)
      ElMessage.error(error?.message || '加载交易流水失败')
      rows.value = []
      total.value = 0
    } finally {
      loading.value = false
    }
  }

  const handleSearch = (keyword: string) => {
    searchKeyword.value = String(keyword || '').trim()
    currentPage.value = 1
    void fetchData()
  }

  const handlePageChange = (page: number) => {
    currentPage.value = page
    void fetchData()
  }

  const handlePageSizeChange = (size: number) => {
    pageSize.value = size
    currentPage.value = 1
    void fetchData()
  }

  const handleSortChange = ({ prop, order }: { prop: string; order: string }) => {
    sortProp.value = prop || ''
    sortOrder.value = order || ''
    currentPage.value = 1
    void fetchData()
  }

  const handleSelectionChange = (selection: any[], meta?: { selectedAllFiltered?: boolean }) => {
    selectedRows.value = Array.isArray(selection) ? selection : []
    selectedAllFiltered.value = Boolean(meta?.selectedAllFiltered)
  }

  const handleSelectAllFiltered = (selected: boolean) => {
    selectedAllFiltered.value = selected
    if (selected) selectedRows.value = []
  }

  watch(filters, () => {
    currentPage.value = 1
    void fetchData()
  }, { deep: true })

  watch(globalSearch, value => {
    searchKeyword.value = String(value || '').trim()
    currentPage.value = 1
    void fetchData()
  })

  watch(locateId, value => {
    highlightId.value = value || ''
    locatePending = Boolean(String(value || '').trim())
    currentPage.value = 1
    void fetchData()
  })

  onMounted(fetchData)

  return {
    rows,
    total,
    currentPage,
    pageSize,
    loading,
    searchKeyword,
    selectedRows,
    selectedAllFiltered,
    highlightId,
    exportOptions,
    fetchData,
    handleSearch,
    handlePageChange,
    handlePageSizeChange,
    handleSortChange,
    handleSelectionChange,
    handleSelectAllFiltered,
  }
}
