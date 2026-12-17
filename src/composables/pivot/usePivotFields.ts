import type { ComputedRef, Ref, ShallowRef } from 'vue'
import { ElMessage } from 'element-plus'

import type { FieldInfo, PivotConfig, PivotResult, PivotValueField } from '@/types/pivot'
import { getFieldLabel as getGlobalLabel } from '@/utils/fields'

interface UsePivotFieldsOptions {
  availableFields: Ref<FieldInfo[]>
  config: Ref<PivotConfig>
  currentCaseId: ComputedRef<string>
  pivotResult: ShallowRef<PivotResult | null>
  generatePivot: () => void | Promise<void>
}

export function usePivotFields({
  availableFields,
  config,
  currentCaseId,
  pivotResult,
  generatePivot
}: UsePivotFieldsOptions) {
  const fetchFields = async (dataType: string) => {
    if (!currentCaseId.value) {
      ElMessage.warning('请先选择案件')
      return
    }

    try {
      const res = await window.electronAPI.pivot.getFields({
        caseId: currentCaseId.value,
        dataType
      })
      if (res.success && res.data) {
        availableFields.value = res.data.map((fieldInfo: any) => {
          const globalLabel = getGlobalLabel(dataType, fieldInfo.field)
          return {
            ...fieldInfo,
            label: (globalLabel && globalLabel !== fieldInfo.field)
              ? globalLabel
              : (fieldInfo.label || fieldInfo.field)
          }
        })
      } else {
        ElMessage.error('获取字段失败：' + res.message)
      }
    } catch (error: any) {
      console.error('获取字段失败:', error)
      ElMessage.error('获取字段失败：' + error.message)
    }
  }

  const addField = (field: string, role: 'row' | 'column' | 'value' | 'filter') => {
    const fieldInfo = availableFields.value.find(item => item.field === field)
    if (!fieldInfo) return

    if (role === 'row') {
      if (!config.value.rowFields.includes(field)) {
        config.value.rowFields.push(field)
      }
    } else if (role === 'column') {
      if (!config.value.columnFields.includes(field)) {
        config.value.columnFields.push(field)
      }
    } else if (role === 'value') {
      config.value.valueFields.push({
        field,
        aggregation: 'SUM',
        label: fieldInfo.label || getGlobalLabel(config.value.dataType, field)
      })
    } else if (role === 'filter') {
      if (!config.value.filterFields.find(item => item.field === field)) {
        config.value.filterFields.push({
          field,
          values: [],
          operator: 'in'
        })
      }
    }
  }

  const removeField = (field: string, role: 'row' | 'column' | 'value' | 'filter', index?: number) => {
    if (role === 'row') {
      config.value.rowFields = config.value.rowFields.filter(item => item !== field)
    } else if (role === 'column') {
      config.value.columnFields = config.value.columnFields.filter(item => item !== field)
    } else if (role === 'value') {
      if (typeof index === 'number') {
        config.value.valueFields.splice(index, 1)
      } else {
        config.value.valueFields = config.value.valueFields.filter(item => item.field !== field)
      }
    } else if (role === 'filter') {
      config.value.filterFields = config.value.filterFields.filter(item => item.field !== field)
    }
  }

  const updateValueField = (field: string, updates: Partial<PivotValueField>, index?: number) => {
    const targetIndex = typeof index === 'number'
      ? index
      : config.value.valueFields.findIndex(item => item.field === field)

    if (targetIndex !== -1 && config.value.valueFields[targetIndex]) {
      config.value.valueFields[targetIndex] = {
        ...config.value.valueFields[targetIndex],
        ...updates
      }
    }
  }

  const updateFilter = (field: string, values: any[]) => {
    const filter = config.value.filterFields.find(item => item.field === field)
    if (filter) {
      filter.values = values
      generatePivot()
    }
  }

  const clearFilter = (field: string) => {
    updateFilter(field, [])
  }

  const setDataType = async (dataType: string) => {
    config.value.dataType = dataType
    config.value.rowFields = []
    config.value.columnFields = []
    config.value.valueFields = []
    config.value.filterFields = []
    pivotResult.value = null
    await fetchFields(dataType)
  }

  return {
    fetchFields,
    addField,
    removeField,
    updateValueField,
    updateFilter,
    clearFilter,
    setDataType
  }
}
