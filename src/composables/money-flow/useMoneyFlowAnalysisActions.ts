import { ref, type Ref } from 'vue'
import { ElMessage } from 'element-plus'

import { logger } from '@/utils/logger'
import type { MoneyFlowChartData, MoneyFlowDirection } from '@/types/moneyFlow'

interface UseMoneyFlowAnalysisActionsOptions {
  currentCaseId: { value: number }
  buildFilters: () => any
  targetAccount: Ref<string>
  direction: Ref<MoneyFlowDirection>
  depth: Ref<number>
  chartData: Ref<MoneyFlowChartData | null>
  hasData: Ref<boolean>
  showSummary: Ref<boolean>
  detectedCycles: Ref<string[][]>
}

export function useMoneyFlowAnalysisActions({
  currentCaseId,
  buildFilters,
  targetAccount,
  direction,
  depth,
  chartData,
  hasData,
  showSummary,
  detectedCycles
}: UseMoneyFlowAnalysisActionsOptions) {
  const loading = ref(false)
  const cycleLoading = ref(false)
  const interestChainLoading = ref(false)
  const investigativeLoading = ref(false)

  const runAnalysis = async () => {
    if (!targetAccount.value) {
      ElMessage.warning('请输入起始账号或姓名')
      return
    }

    loading.value = true
    hasData.value = false
    showSummary.value = false
    detectedCycles.value = []

    try {
      const result = await window.electronAPI.money.analyzeFlow({
        caseId: currentCaseId.value,
        rootTarget: targetAccount.value,
        direction: direction.value,
        maxDepth: depth.value,
        filters: buildFilters(),
      })

      if (result.success && result.data && result.data.nodes.length > 0) {
        chartData.value = result.data
        hasData.value = true
        showSummary.value = true
        if ((result.data as any).truncated) {
          ElMessage.warning(`图谱节点超过 ${(result.data as any).truncatedAtNodes || 5000} 个，只展示了部分结果，请降低层级或增加金额筛选`)
        }
      } else {
        ElMessage.info('未找到相关资金流向数据')
        hasData.value = false
        chartData.value = null
      }
    } catch (error) {
      logger.error('Analysis failed', error)
      ElMessage.error('分析失败')
    } finally {
      loading.value = false
    }
  }

  const detectCycles = async () => {
    cycleLoading.value = true
    detectedCycles.value = []
    try {
      const result = await window.electronAPI.money.detectCycles({
        caseId: currentCaseId.value,
        target: targetAccount.value,
        threshold: 10000,
        maxDepth: 5,
      })

      if (result.success && result.data) {
        if (result.data.length > 0) {
          detectedCycles.value = result.data as string[][]
          if ((result as any).truncated) {
            ElMessage.warning(`发现 ${result.data.length} 个资金闭环；检测达到计算上限，结果不完整，请指定起始账号或提高金额门槛后重试`)
          } else {
            ElMessage.success(`发现 ${result.data.length} 个资金闭环`)
          }
          logger.info('Cycles:', result.data)
          showSummary.value = true
        } else {
          ElMessage.info('未发现资金闭环')
        }
      }
    } catch (error) {
      logger.error('Cycle detection failed', error)
      ElMessage.error('检测失败')
    } finally {
      cycleLoading.value = false
    }
  }

  const runInterestChainAnalysis = async () => {
    if (!targetAccount.value) {
      ElMessage.warning('请输入要回溯的起始账号')
      return
    }

    interestChainLoading.value = true
    try {
      const result = await window.electronAPI.money.analyzeInterestChain({
        caseId: currentCaseId.value,
        rootTarget: targetAccount.value,
        direction: direction.value,
        maxDepth: depth.value
      })

      if (result.success && result.data) {
        chartData.value = result.data
        hasData.value = true
        showSummary.value = true
        ElMessage.success('深度利益链分析完成：已识别风险节点与路径')
      } else {
        ElMessage.info('未发现显著的利益输送迹象')
      }
    } catch (error) {
      logger.error('Interest Chain Analysis failed', error)
      ElMessage.error('深度分析失败')
    } finally {
      interestChainLoading.value = false
    }
  }

  const runInvestigativeReport = async () => {
    investigativeLoading.value = true
    try {
      return await window.electronAPI.analysis.generateInvestigativeReport({
        caseId: currentCaseId.value,
        rootAccount: targetAccount.value
      })
    } catch (error) {
      logger.error('Generate Investigative Report failed', error)
      ElMessage.error('生成研判报告失败')
      return { success: false }
    } finally {
      investigativeLoading.value = false
    }
  }

  return {
    loading,
    cycleLoading,
    interestChainLoading,
    investigativeLoading,
    runAnalysis,
    detectCycles,
    runInterestChainAnalysis,
    runInvestigativeReport
  }
}
