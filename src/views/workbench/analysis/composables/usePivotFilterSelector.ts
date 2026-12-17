import { computed, ref, watch, type Ref } from 'vue'
import { ElMessage } from 'element-plus'

interface UsePivotFilterSelectorOptions {
  caseId: Ref<string>
  dataType: Ref<string>
  field: Ref<string>
  initialValues: Ref<any[]>
}

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error || '未知错误')

export function usePivotFilterSelector({
  caseId,
  dataType,
  field,
  initialValues,
}: UsePivotFilterSelectorOptions) {
  const loading = ref(false)
  const options = ref<any[]>([])
  const searchQuery = ref('')
  const selectedValues = ref<any[]>([...initialValues.value])

  const fetchOptions = async () => {
    if (!caseId.value || !field.value) {
      options.value = []
      return
    }

    loading.value = true
    try {
      const res = await window.electronAPI.analysis.getPivotFilterValues(
        caseId.value,
        dataType.value,
        field.value,
      )
      options.value = res.success ? (res.data || []) : []
    } catch (error) {
      options.value = []
      ElMessage.error('获取筛选选项失败: ' + getErrorMessage(error))
    } finally {
      loading.value = false
    }
  }

  const filteredOptions = computed(() => {
    const query = searchQuery.value.trim().toLowerCase()
    if (!query) return options.value
    return options.value.filter(option => String(option).toLowerCase().includes(query))
  })

  const isAllSelected = computed(() =>
    options.value.length > 0 && selectedValues.value.length === options.value.length,
  )

  const isIndeterminate = computed(() =>
    selectedValues.value.length > 0 && selectedValues.value.length < options.value.length,
  )

  const handleSelectAll = (value: unknown) => {
    selectedValues.value = value ? [...options.value] : []
  }

  watch(
    () => [caseId.value, dataType.value, field.value] as const,
    () => {
      searchQuery.value = ''
      void fetchOptions()
    },
    { immediate: true },
  )

  watch(
    initialValues,
    value => {
      selectedValues.value = [...value]
    },
    { deep: true },
  )

  return {
    loading,
    options,
    searchQuery,
    selectedValues,
    filteredOptions,
    isAllSelected,
    isIndeterminate,
    handleSelectAll,
    fetchOptions,
  }
}
