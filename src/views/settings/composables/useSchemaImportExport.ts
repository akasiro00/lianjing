import { ref, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  buildSchemaDictionaryMarkdown,
  buildSchemaExportConfig
} from '../utils/schemaManagerUtils'

interface UseSchemaImportExportOptions {
  schemas: Ref<any[]>
  loading: Ref<boolean>
  fetchSchemas: () => Promise<void>
}

export function useSchemaImportExport(options: UseSchemaImportExportOptions) {
  const showExportDialog = ref(false)
  const exportSelection = ref<string[]>([])
  const checkAllExport = ref(false)
  const isIndeterminateExport = ref(false)
  const exportFormat = ref('md')

  const handleImport = async () => {
    try {
      const result = await window.electronAPI.file.selectImportFile({
        title: '导入配置文件 (JSON)',
        filters: [{ name: 'JSON Config', extensions: ['json'] }]
      }) as any

      const filePath = Array.isArray(result) ? result[0] : result?.filePaths?.[0]
      if (!filePath) return

      options.loading.value = true
      const importResultRaw = await window.electronAPI.config.importDataType(filePath)
      const importResult = importResultRaw?.success
        ? importResultRaw.data
        : { success: false, message: importResultRaw?.message || '未知错误' }

      if (importResult.success) {
        if (importResult.changes > 0) {
          ElMessage.success(importResult.message)
          await options.fetchSchemas()
        } else {
          ElMessage.info(importResult.message)
        }
      } else {
        ElMessage.error(importResult.message)
      }
    } catch (error: any) {
      ElMessage.error('导入出错: ' + error.message)
    } finally {
      options.loading.value = false
    }
  }

  const openExportDialog = () => {
    exportSelection.value = options.schemas.value.map((schema) => schema.name)
    checkAllExport.value = true
    isIndeterminateExport.value = false
    showExportDialog.value = true
  }

  const handleCheckAllExportChange = (checked: boolean) => {
    exportSelection.value = checked ? options.schemas.value.map((schema) => schema.name) : []
    isIndeterminateExport.value = false
  }

  const handleExportSelectionChange = (value: string[]) => {
    const checkedCount = value.length
    checkAllExport.value = checkedCount === options.schemas.value.length
    isIndeterminateExport.value = checkedCount > 0 && checkedCount < options.schemas.value.length
  }

  const confirmExport = async () => {
    try {
      const targets = options.schemas.value.filter((schema) => exportSelection.value.includes(schema.name))
      if (targets.length === 0) {
        ElMessage.warning('请至少选择一张表')
        return
      }

      if (exportFormat.value === 'json') {
        const savePath = await window.electronAPI.file.selectSaveFile({
          title: '保存数据字典配置',
          defaultPath: 'DataConfig_Export.json',
          filters: [{ name: 'JSON Config', extensions: ['json'] }]
        })

        if (!savePath) return

        await window.electronAPI.file.writeTextFile({
          filePath: savePath,
          content: JSON.stringify(buildSchemaExportConfig(targets), null, 4)
        })
      } else {
        const savePath = await window.electronAPI.file.selectSaveFile({
          title: '保存数据字典',
          defaultPath: 'DataDictionary.md',
          filters: [{ name: 'Markdown Document', extensions: ['md'] }]
        })

        if (!savePath) return

        await window.electronAPI.file.writeTextFile({
          filePath: savePath,
          content: buildSchemaDictionaryMarkdown(targets)
        })
      }

      showExportDialog.value = false
      ElMessage.success({
        message: '导出成功',
        type: 'success',
        duration: 3000,
        zIndex: 9999
      })
    } catch (error: any) {
      ElMessage.error('导出失败: ' + error.message)
    }
  }

  return {
    showExportDialog,
    exportSelection,
    checkAllExport,
    isIndeterminateExport,
    exportFormat,
    handleImport,
    openExportDialog,
    handleCheckAllExportChange,
    handleExportSelectionChange,
    confirmExport
  }
}
