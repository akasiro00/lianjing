import { ref, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import type { PivotConfig, PivotConfigList } from '@/types/pivot'

interface UsePivotConfigPersistenceOptions {
  config: Ref<PivotConfig>
  currentCaseId: Ref<string>
}

export function usePivotConfigPersistence({
  config,
  currentCaseId
}: UsePivotConfigPersistenceOptions) {
  const savedConfigs = ref<PivotConfigList[]>([])

  const fetchConfigs = async () => {
    if (!currentCaseId.value) {
      savedConfigs.value = []
      return
    }

    try {
      const res = await window.electronAPI.pivot.getConfigs(currentCaseId.value)
      if (res.success && res.data) {
        savedConfigs.value = res.data
      }
    } catch (error: any) {
      console.error('获取配置列表失败:', error)
    }
  }

  const saveConfig = async (name?: string) => {
    const configName = name || config.value.name
    if (!configName) {
      ElMessage.warning('请输入配置名称')
      return
    }

    if (!currentCaseId.value) {
      ElMessage.warning('请先选择案件')
      return
    }

    try {
      const res = await window.electronAPI.pivot.saveConfig({
        caseId: currentCaseId.value,
        name: configName,
        config: JSON.parse(JSON.stringify({
          caseId: currentCaseId.value,
          dataType: config.value.dataType,
          rowFields: config.value.rowFields,
          columnFields: config.value.columnFields,
          valueFields: config.value.valueFields,
          filterFields: config.value.filterFields,
          showSubtotals: config.value.showSubtotals,
          showGrandTotal: config.value.showGrandTotal,
          emptyValueAs: config.value.emptyValueAs
        }))
      })

      if (res.success) {
        ElMessage.success('保存成功')
        await fetchConfigs()
      } else {
        ElMessage.error('保存失败：' + res.message)
      }
    } catch (error: any) {
      console.error('保存配置失败:', error)
      ElMessage.error('保存配置失败：' + error.message)
    }
  }

  const loadConfig = async (configId: number | string) => {
    try {
      const res = await window.electronAPI.pivot.loadConfig({
        caseId: currentCaseId.value,
        configId
      })

      if (res.success && res.data) {
        config.value = {
          ...config.value,
          ...res.data
        }
        ElMessage.success('配置已加载')
      } else {
        ElMessage.error('加载失败')
      }
    } catch (error: any) {
      console.error('加载配置失败:', error)
      ElMessage.error('加载失败：' + error.message)
    }
  }

  const deleteConfig = async (configId: number | string) => {
    try {
      const res = await window.electronAPI.pivot.deleteConfig({
        caseId: currentCaseId.value,
        configId
      })

      if (res.success) {
        ElMessage.success('删除成功')
        await fetchConfigs()
      } else {
        ElMessage.error('删除失败：' + res.message)
      }
    } catch (error: any) {
      console.error('删除配置失败:', error)
      ElMessage.error('删除失败：' + error.message)
    }
  }

  return {
    savedConfigs,
    fetchConfigs,
    saveConfig,
    loadConfig,
    deleteConfig
  }
}
