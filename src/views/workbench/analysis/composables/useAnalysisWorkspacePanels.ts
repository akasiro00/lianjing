import type { ComputedRef, Ref } from 'vue'

import { useAnalysisDataGuard } from './useAnalysisDataGuard'
import { useAnalysisResultPanelContext } from './useAnalysisResultPanelContext'
import { useAnalysisToolActivation } from './useAnalysisToolActivation'
import { useAnalysisToolNavigation } from './useAnalysisToolNavigation'
import { useBankCardSummary } from './useBankCardSummary'
import { useDedicatedAnalysisPanels } from './useDedicatedAnalysisPanels'

type MaybeReadonlyRef<T> = Ref<T> | ComputedRef<T>

interface UseAnalysisWorkspacePanelsOptions {
  caseIdRef: MaybeReadonlyRef<string | number | undefined>
  selectedBankCards: MaybeReadonlyRef<string[]>
  selectedSubjectIds: Ref<Array<string | number>>
  selectedSubjectNodes: MaybeReadonlyRef<any[]>
  bankScopeText: MaybeReadonlyRef<string>
  bankEmptyMessage: MaybeReadonlyRef<string>
  activeView: Ref<string>
  activeToolKey: Ref<string>
  activeAnalysisPlugin: Ref<any>
  rightPanelMode: Ref<string>
  showAnalysisConfig: Ref<boolean>
  allPlugins: Ref<any[]>
  selectedAlgorithms: Ref<string[]>
  currentParams: Record<string, any>
  analyzing: Ref<boolean>
  runBatchAnalysis: () => unknown
  updateParam: (pluginId: string, params: any) => void
  openTab: (tab: unknown) => void
}

export const useAnalysisWorkspacePanels = ({
  caseIdRef,
  selectedBankCards,
  selectedSubjectIds,
  selectedSubjectNodes,
  bankScopeText,
  bankEmptyMessage,
  activeView,
  activeToolKey,
  activeAnalysisPlugin,
  rightPanelMode,
  showAnalysisConfig,
  allPlugins,
  selectedAlgorithms,
  currentParams,
  analyzing,
  runBatchAnalysis,
  updateParam,
  openTab
}: UseAnalysisWorkspacePanelsOptions) => {
  const bankPanelState = useBankCardSummary({
    caseId: caseIdRef as Ref<string | number | undefined>,
    selectedBankCards: selectedBankCards as Ref<string[]>,
    bankScopeText: bankScopeText as Ref<string>,
    openTab
  })

  const activationState = useAnalysisToolActivation({
    showAnalysisConfig,
    activeToolKey,
    activeAnalysisPlugin
  })

  const { ensureAnalysisDataSelected } = useAnalysisDataGuard({
    selectedBankCards: selectedBankCards as Ref<string[]>,
    selectedSubjectIds,
    rightPanelMode
  })

  const dedicatedPanels = useDedicatedAnalysisPanels({
    caseId: caseIdRef as Ref<string | number | undefined>,
    selectedBankCards: selectedBankCards as Ref<string[]>,
    selectedSubjectIds,
    selectedSubjects: selectedSubjectNodes as Ref<any[]>,
    activePlugin: activeAnalysisPlugin,
    ensureDataSelected: ensureAnalysisDataSelected,
    openTab
  })

  const navigation = useAnalysisToolNavigation({
    activeView,
    activeToolKey,
    activeAnalysisPlugin,
    showAnalysisConfig,
    rightPanelMode,
    ensureAnalysisDataSelected,
  })

  const resultPanels = useAnalysisResultPanelContext({
    ...activationState,
    ...bankPanelState,
    ...dedicatedPanels,
    showAnalysisConfig,
    caseIdRef,
    bankEmptyMessage,
    activeAnalysisPlugin,
    selectedBankCards,
    selectedSubjectIds,
    selectedSubjectNodes,
    allPlugins,
    selectedAlgorithms,
    currentParams,
    analyzing,
    runBatchAnalysis,
    updateParam,
    handleOpenTool: (pluginId: string) => {
      const plugin = allPlugins.value.find(item => item.id === pluginId)
      if (plugin) navigation.handlePluginSelect(plugin)
    }
  })

  return {
    ...bankPanelState,
    ...resultPanels,
    handleActiveViewUpdate: navigation.handleActiveViewUpdate,
    handlePluginSelect: navigation.handlePluginSelect
  }
}
