import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'

import type { FieldInfo, PivotConfig, PivotResult } from '@/types/pivot'
import { usePivotConfigPersistence } from '@/composables/pivot/usePivotConfigPersistence'
import { usePivotDrilldown } from '@/composables/pivot/usePivotDrilldown'
import { usePivotFields } from '@/composables/pivot/usePivotFields'
import { usePivotGeneration } from '@/composables/pivot/usePivotGeneration'

export function usePivotTable() {
  const route = useRoute()
  const pivotResult = shallowRef<PivotResult | null>(null)
  const availableFields = ref<FieldInfo[]>([])
  const isConfigVisible = ref(true)

  const config = ref<PivotConfig>({
    caseId: '',
    dataType: 'bank',
    name: '',
    rowFields: [],
    columnFields: [],
    valueFields: [],
    filterFields: [],
    showSubtotals: true,
    showGrandTotal: true,
    emptyValueAs: 0
  })

  const currentCaseId = computed(() => {
    return config.value.caseId || route.query.caseId as string || ''
  })

  const {
    savedConfigs,
    fetchConfigs,
    saveConfig,
    loadConfig,
    deleteConfig
  } = usePivotConfigPersistence({
    config,
    currentCaseId
  })

  const {
    drilldownVisible,
    drilldownData,
    drilldownTitle,
    handleDrilldown
  } = usePivotDrilldown({
    config,
    currentCaseId
  })

  const { generatePivot } = usePivotGeneration({
    config,
    currentCaseId,
    pivotResult
  })

  const {
    fetchFields,
    addField,
    removeField,
    updateValueField,
    updateFilter,
    clearFilter,
    setDataType
  } = usePivotFields({
    availableFields,
    config,
    currentCaseId,
    pivotResult,
    generatePivot
  })

  watch(() => route.query.caseId, (newCaseId) => {
    if (newCaseId && newCaseId !== config.value.caseId) {
      config.value.caseId = newCaseId as string
      if (config.value.dataType) {
        fetchFields(config.value.dataType)
        fetchConfigs()
      }
    }
  }, { immediate: true })

  return {
    pivotResult,
    availableFields,
    savedConfigs,
    config,
    drilldownVisible,
    drilldownData,
    drilldownTitle,
    isConfigVisible,
    currentCaseId,
    fetchFields,
    generatePivot,
    handleDrilldown,
    saveConfig,
    fetchConfigs,
    loadConfig,
    deleteConfig,
    addField,
    removeField,
    updateValueField,
    updateFilter,
    clearFilter,
    setDataType
  }
}
