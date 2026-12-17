import { ElMessage } from 'element-plus'
import type { Ref } from 'vue'

interface UseAnalysisDataGuardOptions {
  selectedBankCards: Ref<string[]>
  selectedSubjectIds: Ref<Array<string | number>>
  rightPanelMode: Ref<string>
}

export function useAnalysisDataGuard(options: UseAnalysisDataGuardOptions) {
  const ensureAnalysisDataSelected = () => {
    if (options.selectedBankCards.value.length > 0) return true

    options.rightPanelMode.value = 'bank'

    if (options.selectedSubjectIds.value.length === 0) {
      ElMessage.warning('请先在中间对象列表选择要分析的对象')
    } else {
      ElMessage.warning('所选对象暂无银行卡，请选择包含银行卡的对象或具体银行卡')
    }

    return false
  }

  return {
    ensureAnalysisDataSelected,
  }
}
