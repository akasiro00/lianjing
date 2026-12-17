import { computed, onBeforeUnmount, ref, watch, type ComputedRef, type Ref } from 'vue'
import { logger } from '@/utils/logger'

export type DataWarehouseFilterMap = Record<string, string[]>

interface UseDataWarehouseFiltersOptions {
  caseId: ComputedRef<string | undefined>
  currentDataType: Ref<string>
  reloadFromFirstPage: () => Promise<void> | void
}

export function useDataWarehouseFilters({
  caseId,
  currentDataType,
  reloadFromFirstPage,
}: UseDataWarehouseFiltersOptions) {
  const currentFilterDimension = ref('')
  const dimensionSearch = ref('')
  const dimensionOptions = ref<string[]>([])
  const selectedFilterValues = ref<string[]>([])

  const activeFilters = computed<DataWarehouseFilterMap>(() => {
    if (!currentFilterDimension.value || selectedFilterValues.value.length === 0) {
      return {}
    }

    return {
      [currentFilterDimension.value]: [...selectedFilterValues.value],
    }
  })

  const clearCurrentFilter = () => {
    selectedFilterValues.value = []
  }

  const resetFilters = () => {
    currentFilterDimension.value = ''
    dimensionSearch.value = ''
    dimensionOptions.value = []
    selectedFilterValues.value = []
  }

  const handleDimensionChange = async (activeField: string | string[]) => {
    const field = Array.isArray(activeField) ? activeField[0] : activeField
    const fieldName = String(field || '')

    currentFilterDimension.value = fieldName
    selectedFilterValues.value = []
    dimensionSearch.value = ''

    if (!fieldName) {
      dimensionOptions.value = []
      await reloadFromFirstPage()
      return
    }

    const activeCaseId = caseId.value
    if (!activeCaseId) {
      dimensionOptions.value = []
      return
    }

    try {
      const response = await window.electronAPI?.data.getDistinctValues({
        caseId: activeCaseId,
        dataType: currentDataType.value,
        field: fieldName,
      })

      dimensionOptions.value = response?.success && response.data
        ? response.data.filter(Boolean).map(String)
        : []
    } catch (error) {
      logger.error('Failed to fetch distinct values', error)
      dimensionOptions.value = []
    }
  }

  let filterDebounceTimer: ReturnType<typeof setTimeout> | undefined

  watch(selectedFilterValues, () => {
    if (!currentFilterDimension.value) return

    if (filterDebounceTimer) clearTimeout(filterDebounceTimer)
    filterDebounceTimer = setTimeout(() => {
      void reloadFromFirstPage()
    }, 400)
  }, { deep: true })

  onBeforeUnmount(() => {
    if (filterDebounceTimer) clearTimeout(filterDebounceTimer)
  })

  return {
    currentFilterDimension,
    dimensionSearch,
    dimensionOptions,
    selectedFilterValues,
    activeFilters,
    clearCurrentFilter,
    resetFilters,
    handleDimensionChange,
  }
}
