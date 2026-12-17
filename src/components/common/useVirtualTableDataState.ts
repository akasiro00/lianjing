import { computed, ref, watch, type Ref } from 'vue'
import { TableV2SortOrder } from 'element-plus'
import { debounce } from 'lodash'
import { useTableSort } from '@/composables/useTableSort'
import { getComparableSortValue } from './virtualDataTableUtils'

interface UseVirtualTableDataStateOptions {
  data: Ref<any[]>
  total: Ref<number>
  currentPage: Ref<number>
  pageSize: Ref<number>
  searchValue: Ref<string>
  serverPagination: Ref<boolean>
  emit: (
    event: 'search' | 'sort-change' | 'update:pageSize' | 'update:currentPage',
    ...args: any[]
  ) => void
}

export function useVirtualTableDataState({
  data,
  total,
  currentPage,
  pageSize,
  searchValue,
  serverPagination,
  emit
}: UseVirtualTableDataStateOptions) {
  const internalSearchKeyword = ref(searchValue.value)
  const internalCurrentPage = ref(currentPage.value)
  const internalPageSize = ref(pageSize.value)
  const { sortBy, handleSort: emitSortChange } = useTableSort(emit)

  const sortedData = computed(() => {
    if (serverPagination.value || !sortBy.value.key) return data.value

    const key = sortBy.value.key
    const direction = sortBy.value.order === TableV2SortOrder.DESC ? -1 : 1

    return [...data.value].sort((a: any, b: any) => {
      const left = getComparableSortValue(a?.[key])
      const right = getComparableSortValue(b?.[key])
      if (typeof left === 'number' && typeof right === 'number') {
        return (left - right) * direction
      }
      return String(left).localeCompare(String(right), 'zh-CN', { numeric: true }) * direction
    })
  })

  const paginatedData = computed(() => {
    if (serverPagination.value) {
      return sortedData.value
    }

    const start = (internalCurrentPage.value - 1) * internalPageSize.value
    const end = start + internalPageSize.value
    return sortedData.value.slice(start, end)
  })

  const handleSort = ({ key, order }: { key: any, order: TableV2SortOrder }) => {
    emitSortChange({ key, order })
    if (!serverPagination.value) {
      internalCurrentPage.value = 1
    }
  }

  const handleSearch = () => {
    emit('search', internalSearchKeyword.value)
  }

  const handleInputDebounced = debounce(handleSearch, 500)

  const handlePageSizeChange = (value: number) => {
    internalPageSize.value = value
    internalCurrentPage.value = 1
    emit('update:pageSize', value)
  }

  const handlePageChange = (value: number) => {
    internalCurrentPage.value = value
    emit('update:currentPage', value)
  }

  watch(() => searchValue.value, (value) => {
    internalSearchKeyword.value = value
  })

  watch(() => currentPage.value, (value) => {
    internalCurrentPage.value = value
  })

  watch(() => pageSize.value, (value) => {
    internalPageSize.value = value
  })

  watch(() => total.value, (nextTotal) => {
    const maxPage = Math.ceil(nextTotal / internalPageSize.value) || 1
    if (internalCurrentPage.value > maxPage) {
      internalCurrentPage.value = maxPage
    }
  })

  return {
    internalSearchKeyword,
    internalCurrentPage,
    internalPageSize,
    sortBy,
    sortedData,
    paginatedData,
    handleSort,
    handleSearch,
    handleInputDebounced,
    handlePageSizeChange,
    handlePageChange
  }
}
