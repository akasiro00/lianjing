import type { Ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import { logger } from '@/utils/logger'
import { TemplateManager } from '@/utils/templateManager'

interface UseDataImportGroupActionsOptions {
  groups: Ref<Record<string, any>>
  currentCaseId: Ref<number | string>
  applyTemplate: (groupKey: string, templateId: string) => void | Promise<void>
  getMissingFields: (key: string) => string[]
  updateTemplatesList: () => Promise<void>
}

export function useDataImportGroupActions({
  groups,
  currentCaseId,
  applyTemplate,
  getMissingFields,
  updateTemplatesList,
}: UseDataImportGroupActionsOptions) {
  const handleGroupTypeChange = async (groupKey: string, newType: string) => {
    const group = groups.value[groupKey]
    if (!group) return

    group.dataType = newType
    group.mapping = {}
    group.columnSplits = []
    group.debitCreditMappings = {}
    group.selectedTemplateId = undefined
    group.adapterId = undefined
    group.matchScore = undefined

    if (newType === 'bank') return

    const template = await TemplateManager.detectTypeAndTemplate(group.headers)
    if (template && template.type === group.dataType) {
      applyTemplate(groupKey, template.template.id)
    }
  }

  const handleAddVirtualColumn = (groupKey: string, name: string, defaultValue: string) => {
    const group = groups.value[groupKey]
    if (!group) return

    group.headers.push(name)
    if (!group.customValues) group.customValues = {}
    group.customValues[name] = defaultValue
    if (group.previewData) {
      group.previewData.forEach((row: any) => { row[name] = defaultValue })
    }

    ElMessage.success(`已添加列 "${name}"`)
  }

  const saveAsTemplate = async (groupKey: string) => {
    const group = groups.value[groupKey]
    if (!group) return

    const missing = getMissingFields(groupKey)
    if (missing.length > 0) {
      ElMessage.warning(`无法保存模板，缺少必填字段：${missing.join('、')}`)
      return
    }

    try {
      const isBankAdapter = group.dataType === 'bank'
      const { value: templateName } = await ElMessageBox.prompt(
        isBankAdapter ? '请输入适配方案名称' : '请输入模板名称',
        isBankAdapter ? '另存适配方案' : '保存模板', {
        confirmButtonText: '保存',
        cancelButtonText: '取消',
        inputPlaceholder: '留空时自动使用“数据类型年月日时分秒”',
      })
      const resolvedName = await TemplateManager.resolveUserTemplateName(templateName, group.dataType || '')
      const duplicate = await TemplateManager.findTemplateByName(group.dataType || '', resolvedName)
      let overwrite = false

      if (duplicate) {
        if (isBankAdapter) {
          ElMessage.warning(`已存在同名适配方案“${resolvedName}”，请使用其他名称`)
          return
        }
        if (duplicate.isSystem) {
          ElMessage.warning(`已存在同名系统模板“${resolvedName}”，请使用其他名称`)
          return
        }

        try {
          await ElMessageBox.confirm(`已存在同名模板“${resolvedName}”，是否覆盖？`, '覆盖确认', {
            type: 'warning',
            confirmButtonText: '覆盖',
            cancelButtonText: '取消',
          })
          overwrite = true
        } catch {
          return
        }
      }

      if (isBankAdapter) {
        if (!currentCaseId.value) {
          ElMessage.warning('请先进入一个案件，再验证并保存适配方案')
          return
        }
        if (!group.filePath) {
          ElMessage.warning('当前分组缺少样本文件，无法验证适配方案')
          return
        }

        const response = await window.electronAPI.config.deriveImportAdapter({
          name: resolvedName,
          sampleFilePath: group.filePath,
          sheetName: group.sheetName,
          caseId: currentCaseId.value,
          headers: group.headers,
          mapping: group.mapping,
          columnSplits: group.columnSplits || [],
          debitCreditMappings: group.debitCreditMappings || {},
          customValues: group.customValues,
          defaults: group.templateDefaults,
          baseAdapterId: group.adapterId,
        })
        if (!response.success || !response.data) {
          throw new Error(response.message || '适配方案验证或保存失败')
        }

        await updateTemplatesList()
        const templateId = response.data.adapter.recommendedTemplateId
        group.adapterId = response.data.adapter.id
        if (templateId) await applyTemplate(groupKey, templateId)
        ElMessage.success('适配方案已通过真实入库验证并保存')
        return
      }

      const res = await TemplateManager.saveUserTemplate(
        resolvedName,
        group.dataType || '',
        group.mapping,
        {
          overwrite,
          columnSplits: group.columnSplits || [],
          debitCreditMappings: group.debitCreditMappings || {},
        },
      )

      if (res.success) {
        ElMessage.success('模板保存成功')
        await updateTemplatesList()
        group.selectedTemplateId = res.id
        group.matchScore = 100
      } else {
        ElMessage.error(res.message || '保存失败')
      }
    } catch (error: any) {
      if (error !== 'cancel') {
        logger.error(String(error))
        ElMessage.error('保存模板失败')
      }
    }
  }

  return {
    handleGroupTypeChange,
    handleAddVirtualColumn,
    saveAsTemplate,
  }
}
