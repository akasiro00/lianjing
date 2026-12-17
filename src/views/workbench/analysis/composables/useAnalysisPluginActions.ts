import { ElMessage, ElMessageBox } from 'element-plus'

interface UseAnalysisPluginActionsOptions {
  onRefresh: () => void
}

export function useAnalysisPluginActions({ onRefresh }: UseAnalysisPluginActionsOptions) {
  const handleExportPlugin = async (plugin: any) => {
    if (!plugin.id) return

    try {
      const response = await window.electronAPI.analysis.exportPlugin(plugin.id)
      if (response.success) {
        ElMessage.success(response.message || '导出成功')
        return
      }

      ElMessage.error(`导出失败: ${response.message || '未知错误'}`)
    } catch (error: any) {
      ElMessage.error(`导出出错: ${error?.message || String(error)}`)
    }
  }

  const handleDeletePlugin = async (plugin: any) => {
    if (!plugin.id) return

    try {
      await ElMessageBox.confirm(
        `确定要卸载算法 "${plugin.name}" 吗？此操作不可恢复。`,
        '卸载算法',
        {
          type: 'warning',
          confirmButtonText: '卸载',
          cancelButtonText: '取消',
        },
      )

      const response = await window.electronAPI.analysis.deletePlugin(plugin.id)
      if (response.success) {
        ElMessage.success('卸载成功')
        onRefresh()
        return
      }

      ElMessage.error(`卸载失败: ${response.message || '未知错误'}`)
    } catch (error: any) {
      if (error === 'cancel' || error === 'close') return
      ElMessage.error(`卸载出错: ${error?.message || String(error)}`)
    }
  }

  return {
    handleExportPlugin,
    handleDeletePlugin,
  }
}
