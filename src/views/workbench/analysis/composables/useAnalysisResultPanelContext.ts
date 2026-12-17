import { computed, unref } from 'vue'

export function useAnalysisResultPanelContext(context: Record<string, any>) {
  const resultPanelActive = computed(() => {
    const dedicated = {
      pendingStatement: context.isPendingStatementActive.value,
      accountAppearDisappear: context.isAccountAppearDisappearActive.value,
      shortTimeIncomeExpense: context.isShortTimeIncomeExpenseActive.value,
      commonTransactionFeature: context.isCommonTransactionFeatureActive.value,
      mutualTransaction: context.isMutualTransactionActive.value,
      cashWithdrawalRelation: context.isCashWithdrawalRelationActive.value,
    }

    return {
      ...dedicated,
      dedicatedPanel: Object.values(dedicated).some(Boolean),
      genericPlugin: context.isGenericPluginActive.value,
      analysisConfig: context.showAnalysisConfig.value
    }
  })

  const bankPanel = computed(() => ({
    data: context.bankData.value,
    columns: unref(context.bankColumns) || [],
    total: context.bankSummaryTotal.value,
    currentPage: context.bankPage.value,
    pageSize: context.bankPageSize.value,
    loading: context.bankLoading.value,
    exportOptions: context.bankExportOptions.value,
    caseId: context.caseIdRef.value,
    searchValue: context.bankSearchKeyword.value,
    emptyMessage: context.bankEmptyMessage.value,
    showEmptyHint: context.showBankEmptyHint.value,
    onSearch: context.handleBankSearch,
    onPageChange: context.handleBankPageChange,
    onPageSizeChange: context.handleBankPageSizeChange,
    onSortChange: context.handleBankSortChange,
    onSelectionChange: context.handleBankSelectionChange,
    onOpenSelected: context.openSelectedBankTransactions
  }))

  const dedicatedResultPanel = computed(() => ({
    inlineResultPageSize: context.inlineResultPageSize,
    pendingStatement: {
      keywords: context.pendingStatementKeywords,
      minCount: context.pendingStatementMinCount,
      minAmount: context.pendingStatementMinAmount,
      page: context.pendingStatementPage,
      rows: context.pendingStatementRows.value,
      loading: context.pendingStatementLoading.value,
      onRun: context.runPendingStatementAnalysis,
      onOpenDetail: context.openPendingStatementDetail
    },
    commonFeature: {
      dimension: context.commonFeatureDimension,
      field: context.commonFeatureField,
      minDegree: context.commonFeatureMinDegree,
      maxDegree: context.commonFeatureMaxDegree.value,
      rows: context.commonFeatureRows.value,
      loading: context.commonFeatureLoading.value,
      onRun: context.runCommonTransactionAnalysis,
      onOpenDetail: context.openCommonFeatureDetail
    },
    mutualTransaction: {
      minDegree: context.mutualTransactionMinDegree,
      subjects: context.mutualTransactionSubjects.value,
      rows: context.mutualTransactionRows.value,
      loading: context.mutualTransactionLoading.value,
      onRun: context.runMutualTransactionAnalysis,
      onOpenDetail: context.openMutualTransactionDetail
    },
    cashRelation: {
      windowMode: context.cashRelationWindowMode,
      windowHours: context.cashRelationWindowHours,
      amountTolerance: context.cashRelationAmountTolerance,
      confidenceLevels: context.cashRelationConfidenceLevels,
      enableCombination: context.cashRelationEnableCombination,
      page: context.cashRelationPage,
      canPrevious: context.cashRelationCanPrevious.value,
      canNext: context.cashRelationCanNext.value,
      rows: context.cashRelationRows.value,
      loading: context.cashRelationLoading.value,
      onRun: context.runCashWithdrawalRelationAnalysis,
      onPrevious: context.loadPreviousCashRelationPage,
      onNext: context.loadNextCashRelationPage,
      onOpenDetail: context.openCashRelationDetail
    },
    accountAppear: {
      anchorDate: context.accountAppearAnchorDate,
      daysAfter: context.accountAppearDaysAfter,
      status: context.accountAppearStatus,
      minCount: context.accountAppearMinCount,
      minAmount: context.accountAppearMinAmount,
      rows: context.accountAppearRows.value,
      loading: context.accountAppearLoading.value,
      onRun: context.runAccountAppearDisappearAnalysis,
      onOpenDetail: context.openAccountAppearDetail
    },
    shortTime: {
      windowHours: context.shortTimeWindowHours,
      minAmount: context.shortTimeMinAmount,
      amountTolerance: context.shortTimeAmountTolerance,
      minRatio: context.shortTimeMinRatio,
      maxRatio: context.shortTimeMaxRatio,
      rows: context.shortTimeRows.value,
      loading: context.shortTimeLoading.value,
      onRun: context.runShortTimeIncomeExpenseAnalysis,
      onOpenDetail: context.openShortTimeDetail
    }
  }))

  const pluginResultPanel = computed(() => ({
    plugin: context.activeAnalysisPlugin.value,
    caseId: context.caseIdRef.value,
    selectedBankCards: context.selectedBankCards.value,
    selectedSubjectIds: context.selectedSubjectIds.value,
    selectedSubjectNodes: context.selectedSubjectNodes.value,
    onOpenDetail: context.openPluginResultDetail
  }))

  const configResultPanel = computed(() => ({
    allPlugins: context.allPlugins.value,
    selectedAlgorithms: context.selectedAlgorithms,
    analyzing: context.analyzing.value,
    currentParams: unref(context.currentParams),
    onRun: context.runBatchAnalysis,
    onUpdateParam: context.updateParam,
    onOpenTool: context.handleOpenTool
  }))

  return {
    resultPanelActive,
    bankPanel,
    dedicatedResultPanel,
    pluginResultPanel,
    configResultPanel
  }
}
