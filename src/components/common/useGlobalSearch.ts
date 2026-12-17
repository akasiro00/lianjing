import { nextTick, ref, type Ref } from 'vue'

import { debounce } from '@/utils/timing'
import { logger } from '@/utils/logger'

interface UseGlobalSearchOptions {
  currentCaseId: Ref<number | string | undefined> | undefined
}

export function useGlobalSearch({ currentCaseId }: UseGlobalSearchOptions) {
  const visible = ref(false)
  const searchQuery = ref('')
  const results = ref<any[]>([])
  const loading = ref(false)
  const searchInputRef = ref<any>(null)

  const open = () => {
    visible.value = true
    searchQuery.value = ''
    results.value = []
  }

  const close = () => {
    visible.value = false
  }

  const focusInput = () => {
    nextTick(() => {
      searchInputRef.value?.focus()
    })
  }

  const performSearch = async () => {
    if (!searchQuery.value.trim()) return

    loading.value = true
    try {
      const caseId = currentCaseId?.value || 1
      const res = await window.electronAPI.search.global(caseId, searchQuery.value, {})
      const data = res.success ? res.data : []
      results.value = Array.isArray(data)
        ? data
        : (Array.isArray(data?.results) ? data.results : [])
    } catch (error) {
      logger.error('[GlobalSearch] Search failed:', error)
    } finally {
      loading.value = false
    }
  }

  const handleInput = debounce(() => {
    performSearch()
  }, 500)

  return {
    visible,
    searchQuery,
    results,
    loading,
    searchInputRef,
    open,
    close,
    focusInput,
    performSearch,
    handleInput
  }
}
