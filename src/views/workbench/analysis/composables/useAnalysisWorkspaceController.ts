import { useAnalysisPlugins } from '@/composables/useAnalysisPlugins'
import { useAnalysisReport } from '@/composables/useAnalysisReport'
import { useAnalysisSubjects } from './useAnalysisSubjects'
import { useAnalysisProgressSubscription } from './useAnalysisProgressSubscription'
import { useAnalysisWorkspaceState } from './useAnalysisWorkspaceState'
import { useAnalysisWorkspaceLifecycle } from './useAnalysisWorkspaceLifecycle'
import { useAnalysisWorkspacePanels } from './useAnalysisWorkspacePanels'

export const useAnalysisWorkspaceController = (openTab: (tab: unknown) => void) => {
  const {
    entityStore,
    allSubjects,
    caseIdRef,
    algorithmPanelCollapsed,
    subjectPanelCollapsed,
    activeView,
    activeToolKey,
    activeAnalysisPlugin,
    rightPanelMode,
    showImportModal,
    rightPanelOptions
  } = useAnalysisWorkspaceState()

  const {
    selectedSubjectIds,
    selectedCardNumbers,
    subjectKeyword,
    subjectNodes,
    filteredSubjectNodes,
    selectedSubjectNodes,
    selectedBankCards,
    bankScopeText,
    bankEmptyMessage,
    isSubjectSelected,
    isSubjectExpanded,
    isBankCardSelected,
    toggleSubjectExpand,
    toggleSubject,
    selectAllVisibleSubjects,
    clearSelectedSubjects,
    toggleBankCardSelection,
    clearSelectedBankCards
  } = useAnalysisSubjects(allSubjects, caseIdRef)

  const {
    allPlugins,
    selectedAlgorithms,
    currentParams,
    analyzing,
    showAnalysisConfig,
    progress,
    refreshPlugins,
    updateParam,
    formatTime,
    runBatchAnalysis,
    cancelAnalysisJob
  } = useAnalysisPlugins(caseIdRef, allSubjects, selectedSubjectIds)

  useAnalysisProgressSubscription({
    analyzing,
    selectedAlgorithms,
    progress
  })

  const { tryLoadReport } = useAnalysisReport(
    caseIdRef,
    activeView,
    selectedSubjectIds,
    allPlugins,
    allSubjects,
    currentParams,
    analyzing
  )

  const {
    bankTotal,
    bankPage,
    fetchBankData,
    resultPanelActive,
    bankPanel,
    dedicatedResultPanel,
    pluginResultPanel,
    configResultPanel,
    handleActiveViewUpdate,
    handlePluginSelect
  } = useAnalysisWorkspacePanels({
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
  })

  const { handleRefreshSubjects } = useAnalysisWorkspaceLifecycle({
    caseIdRef,
    entityStore,
    subjectNodes,
    selectedSubjectIds,
    selectedCardNumbers,
    selectedSubjectNodes,
    bankPage,
    fetchBankData,
    analyzing,
    tryLoadReport,
    showAnalysisConfig,
    refreshPlugins
  })

  return {
    entityStore,
    selectedSubjectIds,
    selectedCardNumbers,
    selectedBankCards,
    bankTotal,
    algorithmPanelCollapsed,
    subjectPanelCollapsed,
    activeView,
    rightPanelMode,
    rightPanelOptions,
    showImportModal,
    allPlugins,
    analyzing,
    progress,
    refreshPlugins,
    formatTime,
    cancelAnalysisJob,
    subjectKeyword,
    filteredSubjectNodes,
    isSubjectSelected,
    isSubjectExpanded,
    isBankCardSelected,
    toggleSubjectExpand,
    toggleSubject,
    selectAllVisibleSubjects,
    clearSelectedSubjects,
    toggleBankCardSelection,
    clearSelectedBankCards,
    resultPanelActive,
    bankPanel,
    dedicatedResultPanel,
    pluginResultPanel,
    configResultPanel,
    handleActiveViewUpdate,
    handlePluginSelect,
    handleRefreshSubjects
  }
}
