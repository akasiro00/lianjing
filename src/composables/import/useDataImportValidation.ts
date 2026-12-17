import { computed, type Ref } from 'vue'
import { ElMessage } from 'element-plus'

import type { DataImportFieldDef } from './useDataImportConfigCache'
import { hasFieldInput } from './importCustomValues'

export function useDataImportValidation(
  groups: Ref<Record<string, any>>,
  fieldDefinitionsCache: Ref<Record<string, DataImportFieldDef[]>>,
) {
  const getMissingFields = (key: string) => {
    const group = groups.value[key]
    if (!group?.dataType) return []

    const fields = fieldDefinitionsCache.value[group.dataType]
    if (!fields?.length) return []

    return fields.filter(field => field.required && !hasFieldInput(group, field.key)).map(field => field.label)
  }

  const hasValidMapping = (key: string) => getMissingFields(key).length === 0

  const hasValidGroups = computed(() => (
    Object.keys(groups.value).some(key => hasValidMapping(key))
  ))

  const validateGroup = (key: string) => {
    const missing = getMissingFields(key)
    if (missing.length === 0) {
      groups.value[key].status = 'matched'
      ElMessage.success('校验通过')
      return
    }

    ElMessage.warning(`请完成必填字段映射，缺少：${missing.join('、')}`)
  }

  const validateAllGroups = () => {
    let validCount = 0
    let invalidCount = 0

    for (const key of Object.keys(groups.value)) {
      if (hasValidMapping(key)) {
        groups.value[key].status = 'matched'
        validCount += 1
      } else {
        invalidCount += 1
      }
    }

    if (invalidCount === 0) {
      ElMessage.success(`全部校验通过！共 ${validCount} 个分组`)
    } else {
      ElMessage.warning(`校验完成：${validCount} 个通过，${invalidCount} 个需要完善`)
    }
  }

  return {
    hasValidGroups,
    getMissingFields,
    hasValidMapping,
    validateGroup,
    validateAllGroups,
  }
}
