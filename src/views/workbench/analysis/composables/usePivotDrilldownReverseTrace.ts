import { ref } from 'vue'
import { ElMessage, type TabPaneName } from 'element-plus'
import {
  cloneDrilldownRow,
  findReverseTraceCenterRecordId,
  getReverseTraceSubject,
} from '../utils/pivotDrilldownPresentation'

export interface PivotReverseTraceTab {
  id: string
  title: string
  subject: string
  data: any[]
  highlightId: string | number | null
}

export function usePivotDrilldownReverseTrace(options: { getCaseId: () => string }) {
  const activeTab = ref('main')
  const reverseTabs = ref<PivotReverseTraceTab[]>([])

  const handleTabRemove = (name: TabPaneName) => {
    const nameStr = String(name)
    const index = reverseTabs.value.findIndex(tab => tab.id === nameStr)
    if (index === -1) return

    reverseTabs.value.splice(index, 1)
    if (activeTab.value === nameStr) {
      activeTab.value = 'main'
    }
  }

  const handleReverseTrace = async (row: any, closeMenu: () => void) => {
    const caseId = options.getCaseId()
    if (!caseId) return

    closeMenu()

    const subject = getReverseTraceSubject(row)
    if (!subject) {
      ElMessage.warning('无法识别交易对手，无法反溯')
      return
    }

    try {
      const rawRow = cloneDrilldownRow(row)
      const res = await window.electronAPI.analysis.getTransactionsWithContext(caseId, rawRow, {})
      if (res.success && res.data) {
        const tabId = `trace-${Date.now()}`
        const highlightId = findReverseTraceCenterRecordId(rawRow, res.data)

        reverseTabs.value.push({
          id: tabId,
          title: `反溯：${row.opponent_name || subject}`,
          subject: row.opponent_name || subject,
          data: res.data,
          highlightId,
        })
        activeTab.value = tabId
        ElMessage.success(`反溯成功，已加载 ${res.data.length} 条记录`)
      } else {
        ElMessage.warning('未找到相关流水记录')
      }
    } catch (error: any) {
      ElMessage.error('反溯失败：' + error.message)
    }
  }

  return {
    activeTab,
    reverseTabs,
    handleTabRemove,
    handleReverseTrace,
  }
}

