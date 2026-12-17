import { ref, type Ref } from 'vue'
import { ElMessage } from 'element-plus'

import { useAnalysisPluginPanelRunner } from './useAnalysisPluginPanelRunner'
import { useAccountAppearPanel } from './plugin-dedicated-panels/useAccountAppearPanel'
import { usePendingStatementPanel } from './plugin-dedicated-panels/usePendingStatementPanel'
import { usePluginResultDetailPanel } from './plugin-dedicated-panels/usePluginResultDetailPanel'
import { useShortTimeIncomeExpensePanel } from './plugin-dedicated-panels/useShortTimeIncomeExpensePanel'

interface UsePluginDedicatedAnalysisPanelsOptions {
  caseId: Ref<string | number | undefined>
  selectedBankCards: Ref<string[]>
  selectedSubjectIds: Ref<Array<string | number>>
  selectedSubjects: Ref<any[]>
  activePlugin?: Ref<any>
  ensureDataSelected: () => boolean
  openTab: (tab: unknown) => void
}

export const usePluginDedicatedAnalysisPanels = ({
  caseId,
  selectedBankCards,
  selectedSubjectIds,
  selectedSubjects,
  activePlugin,
  ensureDataSelected,
  openTab,
}: UsePluginDedicatedAnalysisPanelsOptions) => {
  const inlineResultPageSize = ref(100)

  const { runDedicatedPlugin } = useAnalysisPluginPanelRunner({
    selectedBankCards: () => selectedBankCards.value,
    selectedSubjectIds: () => selectedSubjectIds.value,
    selectedSubjects: () => selectedSubjects.value,
    caseId: () => caseId.value,
    ensureDataSelected,
  })

  const openDetailTab = (tab: unknown, missingMessage: string) => {
    if (!tab) {
      ElMessage.warning(missingMessage)
      return
    }

    openTab(tab)
  }

  const pendingStatementPanel = usePendingStatementPanel({
    caseId,
    runDedicatedPlugin,
    openDetailTab,
  })

  const accountAppearPanel = useAccountAppearPanel({
    caseId,
    runDedicatedPlugin,
    openDetailTab,
  })

  const shortTimePanel = useShortTimeIncomeExpensePanel({
    caseId,
    runDedicatedPlugin,
    openDetailTab,
  })

  const pluginResultDetailPanel = usePluginResultDetailPanel({
    caseId,
    activePlugin,
    openDetailTab,
  })

  return {
    inlineResultPageSize,
    ...pendingStatementPanel,
    ...accountAppearPanel,
    ...shortTimePanel,
    ...pluginResultDetailPanel,
  }
}
