import { ref } from 'vue'

import type { MoneyFlowChartData, MoneyFlowDirection } from '@/types/moneyFlow'
import { useMoneyFlowAnalysisActions } from './money-flow/useMoneyFlowAnalysisActions'
import { useMoneyFlowRanking } from './money-flow/useMoneyFlowRanking'

export function useMoneyFlowAnalysis(
  currentCaseId: { value: number },
  buildFilters: () => any,
) {
  const targetAccount = ref('')
  const direction = ref<MoneyFlowDirection>('out')
  const depth = ref(3)
  const hasData = ref(false)
  const showSummary = ref(false)
  const chartData = ref<MoneyFlowChartData | null>(null)
  const detectedCycles = ref<string[][]>([])
  const rankTab = ref('amount')

  const {
    topFlowsByAmount,
    topFlowsByCount,
    hasCycles,
    getDisplayName
  } = useMoneyFlowRanking(chartData)

  const {
    loading,
    cycleLoading,
    interestChainLoading,
    investigativeLoading,
    runAnalysis,
    detectCycles,
    runInterestChainAnalysis,
    runInvestigativeReport
  } = useMoneyFlowAnalysisActions({
    currentCaseId,
    buildFilters,
    targetAccount,
    direction,
    depth,
    chartData,
    hasData,
    showSummary,
    detectedCycles
  })

  return {
    targetAccount,
    direction,
    depth,
    loading,
    cycleLoading,
    interestChainLoading,
    investigativeLoading,
    hasData,
    showSummary,
    chartData,
    detectedCycles,
    rankTab,
    topFlowsByAmount,
    topFlowsByCount,
    hasCycles,
    getDisplayName,
    runAnalysis,
    detectCycles,
    runInterestChainAnalysis,
    runInvestigativeReport,
  }
}
