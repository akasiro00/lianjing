/**
 * @file useDataImportConfig.ts
 * @description 数据导入配置门面：组合配置缓存、映射校验、模板与分组操作能力。
 */

import type { Ref } from 'vue'

import { useDataImportConfigCache } from './import/useDataImportConfigCache'
import { useDataImportGroupActions } from './import/useDataImportGroupActions'
import { useDataImportValidation } from './import/useDataImportValidation'

export function useDataImportConfig(
  groups: Ref<Record<string, any>>,
  activeGroupKey: Ref<string | null>,
  currentCaseId: Ref<number | string>,
  applyTemplate: (groupKey: string, templateId: string) => void | Promise<void>,
) {
  const configCache = useDataImportConfigCache(groups, activeGroupKey)
  const validation = useDataImportValidation(groups, configCache.fieldDefinitionsCache)
  const groupActions = useDataImportGroupActions({
    groups,
    currentCaseId,
    applyTemplate,
    getMissingFields: validation.getMissingFields,
    updateTemplatesList: configCache.updateTemplatesList,
  })

  return {
    ...configCache,
    ...validation,
    ...groupActions,
  }
}
