import { ref, type ComputedRef, type Ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'

import type { ColumnDef } from '@/composables/useColumnResize'
import { clonePlain } from './virtualDataTableContextUtils'

/**
 * 导出前选择是否脱敏（审查报告 M-13），默认脱敏。
 * 返回 true 脱敏、false 导出原始数据、null 用户关闭对话框（取消导出）。
 */
export async function askMaskedExport(): Promise<boolean | null> {
  try {
    await ElMessageBox.confirm(
      '脱敏导出时，证件号、卡号保留前 4 位和后 4 位，手机号保留前 3 位和后 4 位，姓名保留姓。报告外发时请选择脱敏导出。',
      '导出方式',
      {
        confirmButtonText: '脱敏导出（推荐）',
        cancelButtonText: '导出原始数据',
        distinguishCancelAndClose: true,
        type: 'info',
      },
    )
    return true
  } catch (action) {
    return action === 'cancel' ? false : null
  }
}

export interface VirtualTableExportOptions {
  exportOptions: ComputedRef<Record<string, any>>
  data: ComputedRef<any[]>
  localColumns: Ref<ColumnDef[]>
}

export function getExportColumns(columns: ColumnDef[], includeHidden = false) {
  return columns
    .filter((column: any) => (column.visible || includeHidden) && column.key !== 'selection' && column.key !== 'index')
    .map((column) => ({ key: column.key, label: column.label }))
}

export function useVirtualTableExport(options: VirtualTableExportOptions) {
  const exporting = ref(false)

  const handleExport = async () => {
    const exportOptions = options.exportOptions.value || {}

    if (exportOptions.clientSide) {
      try {
        const fileName = exportOptions.fileName || `Export_${new Date().toISOString().slice(0, 10)}`
        const filePath = await window.electronAPI.file.selectSaveFile({
          title: '导出数据（当前列表）',
          defaultPath: `${fileName}.xlsx`,
          filters: [{ name: 'Excel 文件', extensions: ['xlsx'] }]
        })

        if (!filePath) return
        const masked = await askMaskedExport()
        if (masked === null) return

        exporting.value = true

        const res = await window.electronAPI.data.exportArray({
          filePath,
          data: clonePlain(options.data.value),
          columns: getExportColumns(options.localColumns.value, Boolean(exportOptions.includeHiddenColumns)),
          masked,
        })

        if (res.success) {
          ElMessage.success(`导出成功！\n文件已保存: ${filePath}`)
        } else {
          ElMessage.error('导出失败: ' + res.message)
        }
      } catch (err: any) {
        ElMessage.error('导出出错: ' + err.message)
      } finally {
        exporting.value = false
      }
      return
    }

    if (!exportOptions.caseId) {
      ElMessage.warning('缺少导出参数 (caseId)')
      return
    }

    try {
      const filePath = await window.electronAPI.file.selectSaveFile({
        title: '导出数据（全量）',
        defaultPath: `${exportOptions.dataType}_export_${new Date().toISOString().slice(0, 10)}.xlsx`,
        filters: [{ name: 'Excel 文件', extensions: ['xlsx'] }]
      })

      if (!filePath) return
      const masked = await askMaskedExport()
      if (masked === null) return

      exporting.value = true

      const res = await window.electronAPI.data.exportAll({
        ...clonePlain(exportOptions),
        columns: getExportColumns(options.localColumns.value),
        filePath,
        masked,
      })

      if (res.success) {
        ElMessage.success(`导出成功！\n文件已保存: ${filePath}`)
      } else {
        ElMessage.error('导出失败: ' + res.message)
      }
    } catch (err: any) {
      ElMessage.error('导出出错: ' + err.message)
    } finally {
      exporting.value = false
    }
  }

  return {
    exporting,
    handleExport
  }
}
