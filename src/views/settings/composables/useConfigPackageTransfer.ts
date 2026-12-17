import { ref } from 'vue'
import { ElMessage } from 'element-plus'

import { initFields } from '@/utils/fields'

export function useConfigPackageTransfer() {
  const exportDialogVisible = ref(false)
  const exporting = ref(false)
  const exportOptions = ref([
    'dataConfig',
    'fieldConfig',
    'aiTemplates',
    'analyzerProfiles',
    'importTemplates',
    'importAdapters',
  ])

  const importDialogVisible = ref(false)
  const importing = ref(false)
  const importPackageInfo = ref<any>(null)
  const importSelection = ref<string[]>([])

  const openExportDialog = () => {
    exportDialogVisible.value = true
  }

  const executeExport = async () => {
    exporting.value = true
    try {
      const result = await window.electronAPI.config.exportConfigPackage({
        dataConfig: exportOptions.value.includes('dataConfig'),
        fieldConfig: exportOptions.value.includes('fieldConfig'),
        aiTemplates: exportOptions.value.includes('aiTemplates'),
        analyzerProfiles: exportOptions.value.includes('analyzerProfiles'),
        importTemplates: exportOptions.value.includes('importTemplates'),
        importAdapters: exportOptions.value.includes('importAdapters')
      })

      if (result.success) {
        ElMessage.success(`导出成功: ${result.message}`)
        exportDialogVisible.value = false
      } else if (result.message !== 'Cancelled') {
        ElMessage.error(`导出失败: ${result.message}`)
      }
    } catch (error: any) {
      ElMessage.error(`导出错误: ${error.message}`)
    } finally {
      exporting.value = false
    }
  }

  const handleImportClick = async () => {
    try {
      const path = await window.electronAPI.config.selectImportPackage()
      if (!path) return

      const info = await window.electronAPI.config.inspectPackage(path)
      if (info.success) {
        importPackageInfo.value = {
          path,
          manifest: info.manifest,
          contains: info.contains
        }

        importSelection.value = [
          info.contains.dataConfig && 'dataConfig',
          info.contains.fieldConfig && 'fieldConfig',
          info.contains.aiTemplates && 'aiTemplates',
          info.contains.analyzerProfiles && 'analyzerProfiles',
          info.contains.importTemplates && 'importTemplates',
          info.contains.importAdapters && 'importAdapters',
        ].filter(Boolean) as string[]

        importDialogVisible.value = true
      }
    } catch (error: any) {
      ElMessage.error(`读取配置包失败: ${error.message}`)
    }
  }

  const executeImport = async () => {
    if (!importPackageInfo.value) return
    importing.value = true
    try {
      const result = await window.electronAPI.config.importConfigPackage(importPackageInfo.value.path, {
        dataConfig: importSelection.value.includes('dataConfig'),
        fieldConfig: importSelection.value.includes('fieldConfig'),
        aiTemplates: importSelection.value.includes('aiTemplates'),
        analyzerProfiles: importSelection.value.includes('analyzerProfiles'),
        importTemplates: importSelection.value.includes('importTemplates'),
        importAdapters: importSelection.value.includes('importAdapters')
      })

      if (result.success) {
        ElMessage.success('导入成功，配置已更新。')
        importDialogVisible.value = false
        await initFields()
      } else if (result.message !== 'Cancelled') {
        ElMessage.error(`导入失败: ${result.message}`)
      }
    } catch (error: any) {
      ElMessage.error(`导入错误: ${error.message}`)
    } finally {
      importing.value = false
    }
  }

  return {
    exportDialogVisible,
    exporting,
    exportOptions,
    importDialogVisible,
    importing,
    importPackageInfo,
    importSelection,
    openExportDialog,
    executeExport,
    handleImportClick,
    executeImport
  }
}
