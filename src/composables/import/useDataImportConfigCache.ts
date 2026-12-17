import { computed, ref, type Ref } from 'vue'
import { ElMessage } from 'element-plus'

import { logger } from '@/utils/logger'
import { TemplateManager } from '@/utils/templateManager'

export interface DataImportFieldDef {
  key: string
  label: string
  required: boolean
}

export function useDataImportConfigCache(
  groups: Ref<Record<string, any>>,
  activeGroupKey: Ref<string | null>,
) {
  const fieldDefinitionsCache = ref<Record<string, DataImportFieldDef[]>>({})
  const uniqueKeysCache = ref<Record<string, string[]>>({})
  const templatesList = ref<any[]>([])

  const fetchDataConfig = async () => {
    try {
      const res = await window.electronAPI.config.getDataConfig()
      const config = (res && res.success) ? res.data : {}
      const nextFieldDefinitions: Record<string, DataImportFieldDef[]> = {}
      const nextUniqueKeys: Record<string, string[]> = {}

      Object.entries(config).forEach(([key, val]: [string, any]) => {
        if (!val || !Array.isArray(val.fields)) return

        nextFieldDefinitions[key] = val.fields.map((field: any) => ({
          key: field.key,
          label: field.label,
          required: field.required || false,
        }))
        nextUniqueKeys[key] = val.uniqueKeys || []
      })

      fieldDefinitionsCache.value = nextFieldDefinitions
      uniqueKeysCache.value = nextUniqueKeys
    } catch (error) {
      logger.error('Failed to fetch data config:', error)
      ElMessage.error('获取数据配置失败')
    }
  }

  const updateTemplatesList = async () => {
    try {
      const allTemplates = await TemplateManager.getAllTemplates()
      templatesList.value = Object.values(allTemplates)
    } catch (error) {
      logger.error('Failed to load templates', error)
    }
  }

  const activeGroup = computed(() => {
    if (!activeGroupKey.value) return null
    return groups.value[activeGroupKey.value] || null
  })

  const availableTemplates = computed(() => {
    if (!activeGroup.value?.dataType) return []
    return templatesList.value.filter((template: any) => template.dataType === activeGroup.value.dataType)
  })

  const currentFieldDefinitions = computed(() => {
    if (!activeGroup.value?.dataType) return []
    return fieldDefinitionsCache.value[activeGroup.value.dataType] || []
  })

  const currentUniqueKeys = computed(() => {
    if (!activeGroup.value?.dataType) return []
    return uniqueKeysCache.value[activeGroup.value.dataType] || []
  })

  return {
    fieldDefinitionsCache,
    uniqueKeysCache,
    templatesList,
    availableTemplates,
    currentFieldDefinitions,
    currentUniqueKeys,
    fetchDataConfig,
    updateTemplatesList,
  }
}
