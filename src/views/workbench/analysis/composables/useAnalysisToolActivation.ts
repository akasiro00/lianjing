import { computed, type Ref } from 'vue'

interface UseAnalysisToolActivationOptions {
  showAnalysisConfig: Ref<boolean>
  activeToolKey: Ref<string>
  activeAnalysisPlugin: Ref<any>
}

export const useAnalysisToolActivation = ({
  showAnalysisConfig,
  activeToolKey,
  activeAnalysisPlugin
}: UseAnalysisToolActivationOptions) => {
  const inactive = computed(() => false)

  const isGenericPluginActive = computed(() => {
    return !showAnalysisConfig.value
      && activeAnalysisPlugin.value
      && activeToolKey.value
  })

  return {
    isPendingStatementActive: inactive,
    isAccountAppearDisappearActive: inactive,
    isShortTimeIncomeExpenseActive: inactive,
    isCommonTransactionFeatureActive: inactive,
    isMutualTransactionActive: inactive,
    isCashWithdrawalRelationActive: inactive,
    isGenericPluginActive
  }
}
