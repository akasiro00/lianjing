import { ref, watch, type Ref } from 'vue'

interface UseCommonDataTableStateOptions {
  currentPage: Ref<number>
  pageSize: Ref<number>
  emitPageChange: (page: number) => void
  emitPageSizeChange: (pageSize: number) => void
  emitSearch: (keyword: string) => void
}

export function useCommonDataTableState(options: UseCommonDataTableStateOptions) {
  const internalSearchKeyword = ref('')
  const internalCurrentPage = ref(options.currentPage.value)
  const internalPageSize = ref(options.pageSize.value)

  watch(options.currentPage, value => {
    internalCurrentPage.value = value
  })

  watch(options.pageSize, value => {
    internalPageSize.value = value
  })

  const handleSearch = () => {
    options.emitSearch(internalSearchKeyword.value)
  }

  const handlePageSizeChange = (value: number) => {
    options.emitPageSizeChange(value)
  }

  const handlePageChange = (value: number) => {
    options.emitPageChange(value)
  }

  return {
    internalSearchKeyword,
    internalCurrentPage,
    internalPageSize,
    handleSearch,
    handlePageSizeChange,
    handlePageChange,
  }
}
