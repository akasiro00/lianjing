import { ref, shallowRef, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import type { PivotConfig } from '@/types/pivot'

interface UsePivotDrilldownOptions {
  config: Ref<PivotConfig>
  currentCaseId: Ref<string>
}

export function parsePivotKeyToFilters(key: string, fields: string[]): Record<string, any> {
  if (!key || key === '__ALL__') {
    return {}
  }

  const values = key.split('||')
  const filters: Record<string, any> = {}

  fields.forEach((field, index) => {
    const value = values[index]
    filters[field] = value === '__NULL__' ? null : value
  })

  return filters
}

export function usePivotDrilldown({
  config,
  currentCaseId
}: UsePivotDrilldownOptions) {
  const drilldownVisible = ref(false)
  const drilldownData = shallowRef<any[]>([])
  const drilldownTitle = ref('')

  const handleDrilldown = async (cellInfo: { rowKey: string; colKey: string; label?: string }) => {
    const { rowKey, colKey } = cellInfo
    const rowFilters = parsePivotKeyToFilters(rowKey, config.value.rowFields)
    const colFilters = parsePivotKeyToFilters(colKey, config.value.columnFields)

    try {
      const res = await window.electronAPI.pivot.drilldown({
        caseId: currentCaseId.value,
        dataType: config.value.dataType,
        rowFilters,
        colFilters,
        filterFields: JSON.parse(JSON.stringify(config.value.filterFields)),
        limit: 1000
      })

      if (res.success) {
        drilldownData.value = res.data || []
        drilldownTitle.value = cellInfo.label || '明细数据'
        drilldownVisible.value = true
      } else {
        ElMessage.error('获取明细失败：' + res.message)
      }
    } catch (error: any) {
      console.error('钻取失败:', error)
      ElMessage.error('钻取失败：' + error.message)
    }
  }

  return {
    drilldownVisible,
    drilldownData,
    drilldownTitle,
    handleDrilldown
  }
}
