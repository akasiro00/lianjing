import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { TemplateManager } from '@/utils/templateManager'
import type { Template } from '@/utils/templateManager'
import { dataTypes, dataTypeIcons } from '@/utils/fields'
import { logger } from '@/utils/logger'
import { useCaseStore } from '@/stores/case'
import { buildTemplateMappingRows } from '../utils/templateMappingRows'
import {
  selectAdapterValidationSheet,
  unwrapInspectedSheets,
} from '../utils/adapterValidationSample'

type EditMode = 'edit' | 'copy'

const mappingSourceSignature = (
  mappings: Record<string, string | string[]>,
  fieldKey: string,
) => [mappings[fieldKey]]
  .flat()
  .filter((value): value is string => typeof value === 'string')
  .sort()
  .join('\u0000')

export function useTemplateManageController() {
  const caseStore = useCaseStore()
  const currentDataType = ref('bank')
  const allTemplates = ref<Record<string, Template>>({})
  const dialogVisible = ref(false)
  const editDialogVisible = ref(false)
  const currentTemplate = ref<Template | null>(null)
  const editingTemplate = ref<Template | null>(null)
  const editMode = ref<EditMode>('edit')
  const sampleFilePath = ref('')
  const saving = ref(false)
  let cleanupConfigListener: (() => void) | null = null

  const sidebarItems = computed(() => Object.keys(dataTypes).map(type => ({
    type,
    label: dataTypes[type],
    icon: dataTypeIcons[type],
  })))

  const templates = computed(() => {
    return Object.values(allTemplates.value).filter(template => template.dataType === currentDataType.value)
  })

  const mappingList = computed(() => buildTemplateMappingRows(currentTemplate.value))

  const handleTypeSelect = (type: string) => {
    currentDataType.value = type
  }

  const refreshList = async () => {
    try {
      allTemplates.value = await TemplateManager.getAllTemplates()
      logger.debug('[TemplateManage] Refreshed templates. Current Type:', currentDataType.value)
    } catch (error) {
      logger.error('[TemplateManage] Failed to refresh templates:', error)
      ElMessage.error('刷新模板列表失败')
    }
  }

  const handleView = (template: Template) => {
    currentTemplate.value = template
    dialogVisible.value = true
  }

  const handleEdit = (template: Template) => {
    if (template.isSystem) {
      ElMessage.info('系统内置模板请先复制为用户模板再编辑')
      handleCopy(template)
      return
    }

    editingTemplate.value = template
    editMode.value = 'edit'
    sampleFilePath.value = ''
    editDialogVisible.value = true
  }

  const handleCopy = (template: Template) => {
    editingTemplate.value = template
    editMode.value = 'copy'
    sampleFilePath.value = ''
    editDialogVisible.value = true
  }

  const selectValidationSample = async () => {
    const result = await window.electronAPI.file.selectImportFile({
      title: '选择方案验证样本',
      filters: [
        { name: 'Excel / CSV', extensions: ['xlsx', 'xls', 'csv'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    }) as any
    if (result && !result.canceled && Array.isArray(result.filePaths)) {
      sampleFilePath.value = result.filePaths[0] || ''
    }
  }

  const replaceSourceTemplate = async (template: Template) => {
    if (editMode.value !== 'edit' || template.isSystem) return true

    if (template.adapterId) {
      const removal = await window.electronAPI.config.removeImportAdapter(template.adapterId)
      return removal.success && removal.data !== false
    }

    const removal = await TemplateManager.deleteUserTemplate(template.id)
    return removal.success
  }

  const handleSaveEdit = async (payload: { name: string; mappings: Record<string, string | string[]> }) => {
    const template = editingTemplate.value
    if (!template) return

    saving.value = true
    try {
      const debitCreditMappings = mappingSourceSignature(template.mappings, 'debit_credit_flag')
        === mappingSourceSignature(payload.mappings, 'debit_credit_flag')
        ? (template.debitCreditMappings || {})
        : {}
      const templateId = editMode.value === 'edit' ? template.id : undefined
      const resolvedName = await TemplateManager.resolveUserTemplateName(payload.name, template.dataType)
      const duplicate = await TemplateManager.findTemplateByName(template.dataType, resolvedName, templateId)
      let overwrite = false

      if (duplicate) {
        if (template.dataType === 'bank') {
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

      if (template.dataType === 'bank') {
        if (!caseStore.currentCaseId) {
          ElMessage.warning('请先进入一个案件，再验证并保存适配方案')
          return
        }
        if (!sampleFilePath.value) {
          ElMessage.warning('请选择用于真实入库验证的样本文件')
          return
        }

        const inspected = unwrapInspectedSheets(
          await window.electronAPI.file.inspectFiles([sampleFilePath.value]),
        )
        const sampleSheet = selectAdapterValidationSheet(inspected, template)
        if (!sampleSheet?.headers) {
          throw new Error('样本中没有找到可用于该方案的明细 Sheet')
        }

        const response = await window.electronAPI.config.deriveImportAdapter({
          name: resolvedName,
          sampleFilePath: sampleFilePath.value,
          sheetName: sampleSheet.sheetName,
          caseId: caseStore.currentCaseId,
          headers: sampleSheet.headers,
          mapping: payload.mappings,
          columnSplits: template.columnSplits || [],
          debitCreditMappings,
          defaults: template.defaults,
          baseAdapterId: template.adapterId,
        })
        if (!response.success || !response.data) {
          throw new Error(response.message || '适配方案验证或保存失败')
        }

        const sourceRemoved = await replaceSourceTemplate(template)
        editDialogVisible.value = false
        await refreshList()
        if (!sourceRemoved) {
          ElMessage.warning('新方案已保存，但旧方案清理失败，请在方案列表中手动处理')
          return
        }
        ElMessage.success(editMode.value === 'copy' ? '已复制为用户适配方案' : '适配方案已验证并保存')
        return
      }

      const result = await TemplateManager.saveUserTemplate(
        resolvedName,
        template.dataType,
        payload.mappings,
        {
          id: templateId,
          overwrite,
          columnSplits: template.columnSplits || [],
          debitCreditMappings,
        }
      )

      if (!result.success) {
        ElMessage.error(result.message || '保存失败')
        return
      }

      editDialogVisible.value = false
      await refreshList()
      ElMessage.success(editMode.value === 'copy' ? '已复制为用户模板' : '模板已保存')
    } catch (error: any) {
      logger.error('[TemplateManage] Failed to save template:', error)
      ElMessage.error(`保存失败: ${error?.message || '未知错误'}`)
    } finally {
      saving.value = false
    }
  }

  const handleDelete = async (template: Template) => {
    if (template.isSystem) {
      ElMessage.warning('系统内置模板无法删除')
      return
    }

    try {
      await ElMessageBox.confirm(`确定要删除方案“${template.name}”吗？`, '删除确认', {
        type: 'warning',
        confirmButtonText: '删除',
        cancelButtonText: '取消',
      })
    } catch {
      return
    }

    try {
      if (template.adapterId) {
        const result = await window.electronAPI.config.removeImportAdapter(template.adapterId)
        if (!result.success) {
          ElMessage.error(result.message || '删除失败')
          return
        }
        if (result.data === false) {
          const templateRemoval = await TemplateManager.deleteUserTemplate(template.id)
          if (!templateRemoval.success) {
            ElMessage.error(templateRemoval.message || '删除失败')
            return
          }
        }
      } else {
        const result = await TemplateManager.deleteUserTemplate(template.id)
        if (!result.success) {
          ElMessage.error(result.message || '删除失败')
          return
        }
      }

      await refreshList()
      ElMessage.success('删除成功')
    } catch (error: any) {
      ElMessage.error(`删除失败: ${error?.message || '未知错误'}`)
    }
  }

  onMounted(() => {
    void refreshList()
    cleanupConfigListener = window.electronAPI?.config?.onConfigChanged?.(() => {
      void refreshList()
    }) || null
  })

  onUnmounted(() => {
    cleanupConfigListener?.()
    cleanupConfigListener = null
  })

  return {
    dataTypes,
    currentDataType,
    allTemplates,
    dialogVisible,
    editDialogVisible,
    currentTemplate,
    editingTemplate,
    editMode,
    sampleFilePath,
    saving,
    sidebarItems,
    templates,
    mappingList,
    handleTypeSelect,
    refreshList,
    handleView,
    handleEdit,
    handleCopy,
    selectValidationSample,
    handleSaveEdit,
    handleDelete,
  }
}
