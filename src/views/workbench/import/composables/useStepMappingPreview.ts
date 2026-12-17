import { computed, onMounted, ref, toRaw, watch } from 'vue'
import { hasFieldInput, resolveGroupCustomValues } from '@/composables/import/importCustomValues'
import type {
  DataImportColumnSplit,
  DataImportDebitCreditMappings,
} from '../../../../../electron/common/types'

interface Group {
  dataType?: string
  mapping: Record<string, string | string[]>
  columnSplits?: DataImportColumnSplit[]
  debitCreditMappings?: DataImportDebitCreditMappings
  previewData?: Record<string, any>[]
  customValues?: Record<string, any>
  completionValues?: Record<string, any>
}

interface StepMappingPreviewProps {
  group?: Group
  uniqueKeys: string[]
}

export function useStepMappingPreview(props: StepMappingPreviewProps) {
  const cleanedPreviewData = ref<any[]>([])

  const updatePreview = async () => {
    if (!props.group || !props.group.dataType || !props.group.previewData || props.group.previewData.length === 0) {
      cleanedPreviewData.value = []
      return
    }

    try {
      const rawPreviewData = toRaw(props.group.previewData)
      const rows = rawPreviewData.slice(0, 5).map(row => toRaw(row))

      if (window.electronAPI?.data?.previewMapping) {
        const res = await window.electronAPI.data.previewMapping({
          dataType: props.group.dataType,
          mapping: toRaw(props.group.mapping),
          columnSplits: toRaw(props.group.columnSplits || []),
          debitCreditMappings: toRaw(props.group.debitCreditMappings || {}),
          customValues: toRaw(resolveGroupCustomValues(props.group)),
          rows
        })
        cleanedPreviewData.value = (res && res.success) ? (res.data || []) : []
      }
    } catch (error) {
      console.error('Failed to update preview:', error)
      cleanedPreviewData.value = []
    }
  }

  const deduplicationHint = computed(() => {
    if (!props.uniqueKeys || props.uniqueKeys.length === 0) return ''
    if (!props.group) return ''

    const mappedUniqueKeys = props.uniqueKeys.filter(key => {
      return hasFieldInput(props.group!, key)
    })

    if (mappedUniqueKeys.length === props.uniqueKeys.length) {
      return `已映射所有唯一性约束字段 (${props.uniqueKeys.join(', ')}), 将根据这些字段进行去重。`
    }

    const missing = props.uniqueKeys.filter(key => !mappedUniqueKeys.includes(key))
    return `注意: 缺少唯一性约束字段 (${missing.join(', ')}), 可能会导致重复数据或去重失效。`
  })

  watch(() => props.group ? [
    props.group.mapping,
    props.group.columnSplits,
    props.group.debitCreditMappings,
    props.group.dataType,
    props.group.customValues,
    props.group.completionValues,
  ] : [], () => {
    updatePreview()
  }, { deep: true })

  onMounted(() => {
    updatePreview()
  })

  return {
    cleanedPreviewData,
    deduplicationHint,
    updatePreview
  }
}
