import { computed, ref, type ComputedRef } from 'vue'
import { ElMessage } from 'element-plus'
import type { FieldInfo } from '@/types/pivot'
import { getFieldLabel } from '@/utils/fields'
import { logger } from '@/utils/logger'
import {
  pivotModes,
  virtualFieldLabels,
  type PivotMode
} from '../utils/bankPivotConfig'

export function useBankPivotModeState(caseId: ComputedRef<string | number>) {
  const activeMode = ref('counterparty')
  const activeField = ref('opponent_name')
  const availableFields = ref<FieldInfo[]>([])

  const availableFieldSet = computed(() => new Set(availableFields.value.map((field) => field.field)))
  const activeModeConfig = computed(() => pivotModes.find((mode) => mode.key === activeMode.value) || pivotModes[1])
  const summaryGroupField = computed(() => activeField.value || activeModeConfig.value.fields[0] || 'opponent_name')
  const summaryDisplayLabel = computed(() => getLabel(summaryGroupField.value) || activeModeConfig.value.label)
  const summarySectionTitle = computed(() => `${summaryDisplayLabel.value}统计`)

  const isVirtualSummaryField = (field: string) => Boolean(virtualFieldLabels[field])

  const activeModeFields = computed(() => {
    const matched = activeModeConfig.value.fields.filter((field) => {
      return isVirtualSummaryField(field) || availableFieldSet.value.has(field) || field === 'id'
    })
    return matched.length > 0 ? matched : availableFields.value.slice(0, 8).map((field) => field.field)
  })

  const getLabel = (field: string) => {
    if (virtualFieldLabels[field]) return virtualFieldLabels[field]

    const globalLabel = getFieldLabel('bank', field)
    if (globalLabel && globalLabel !== field) return globalLabel

    return availableFields.value.find((item) => item.field === field)?.label || field
  }

  const fetchFields = async () => {
    if (!caseId.value || !window.electronAPI?.pivot?.getFields) return

    try {
      const res = await window.electronAPI.pivot.getFields({
        caseId: String(caseId.value),
        dataType: 'bank'
      })

      if (res?.success === false) {
        throw new Error(res.message || '获取透视字段失败')
      }

      availableFields.value = Array.isArray(res?.data)
        ? res.data.map((field: FieldInfo) => ({
          ...field,
          label: getLabel(field.field)
        }))
        : []

      if (!activeModeFields.value.includes(activeField.value)) {
        activeField.value = activeModeConfig.value.fields[0] || activeModeFields.value[0] || activeField.value || ''
      }
    } catch (error: any) {
      logger.error('[BankPivotAnalysis] Failed to fetch fields:', error)
      ElMessage.error(error?.message || '获取透视字段失败')
    }
  }

  const getModeDefaultField = (mode: PivotMode) => mode.defaultField || mode.fields[0] || ''

  const getModeActiveOptionLabel = (mode: PivotMode) => {
    if (activeMode.value !== mode.key) return ''
    return mode.children?.find((child) => child.field === activeField.value)?.label.replace(/^按/, '') || ''
  }

  const selectModeState = (modeKey: string, field?: string) => {
    const mode = pivotModes.find((item) => item.key === modeKey) || pivotModes[1]
    const currentChildField = mode.children?.some((child) => child.field === activeField.value)
      ? activeField.value
      : ''
    const nextField = field || (activeMode.value === modeKey ? currentChildField : '') || getModeDefaultField(mode)
    if (activeMode.value === modeKey && activeField.value === nextField) return false

    activeMode.value = modeKey
    activeField.value = nextField || activeModeFields.value[0] || ''
    return true
  }

  return {
    activeMode,
    activeField,
    availableFields,
    activeModeConfig,
    activeModeFields,
    summaryGroupField,
    summaryDisplayLabel,
    summarySectionTitle,
    getLabel,
    fetchFields,
    getModeActiveOptionLabel,
    selectModeState
  }
}
