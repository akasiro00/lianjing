import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'

import { buildSelectedSubjectLookup } from '../../utils/analysisSelection'
import { createRowIdBankTransactionDetailTab } from '../../utils/analysisDrilldown'
import { runAnalysisPlugin } from '../../utils/analysisPluginRunner'
import { openAnalysisDetailTab } from './detailTabs'
import type { LocalDedicatedAnalysisPanelOptions } from './types'

export function useMutualTransactionPanel({
  caseId,
  selectedBankCards,
  selectedSubjects,
  ensureDataSelected,
  openTab
}: LocalDedicatedAnalysisPanelOptions) {
  const mutualTransactionMinDegree = ref(1)
  const mutualTransactionLoading = ref(false)
  const mutualTransactionMatrix = ref<Record<string, any>>({})
  const mutualTransactionSubjects = ref<any[]>([])

  const mutualTransactionRows = computed(() => {
    return mutualTransactionSubjects.value.map((source) => ({
      source,
      cells: mutualTransactionSubjects.value.map((target) => {
        const key = `${source.id}|${target.id}`
        return {
          key,
          target,
          stats: mutualTransactionMatrix.value[key] || null
        }
      })
    }))
  })

  const openMutualTransactionDetail = (source: any, target: any, stats: any) => {
    openAnalysisDetailTab(
      openTab,
      createRowIdBankTransactionDetailTab({
        rowIds: stats?.rowIds || [],
        tabId: `bank-detail-mutual-${source.id}-${target.id}-${Date.now()}`,
        title: `相互交易流水(${source.name}-${target.name})`,
        caseId: caseId.value,
        description: `${source.name} 与 ${target.name} 的相互交易流水，共 ${stats.count} 笔`
      }),
      '当前单元格缺少可钻取的流水ID'
    )
  }

  const runMutualTransactionAnalysis = async () => {
    if (!ensureDataSelected()) return

    const { selectedSubjects: scopedSubjects, cardOwnerMap } = buildSelectedSubjectLookup(
      selectedSubjects.value,
      selectedBankCards.value
    )
    const selectedCards = Array.from(cardOwnerMap.keys())

    mutualTransactionSubjects.value = scopedSubjects
    mutualTransactionMatrix.value = {}

    if (scopedSubjects.length === 0 || selectedCards.length === 0) {
      ElMessage.warning('所选对象中没有可用于分析的银行卡')
      return
    }

    mutualTransactionLoading.value = true
    try {
      const { rows } = await runAnalysisPlugin(
        'mutual_transaction',
        caseId.value,
        {
          cardNumbers: selectedCards,
          subjects: scopedSubjects,
          minDegree: mutualTransactionMinDegree.value
        },
        { failureMessage: '相互交易分析失败' }
      )
      const matrix: Record<string, any> = {}
      rows.forEach((row) => {
        const leftKey = String(row.subject_a_key || '')
        const rightKey = String(row.subject_b_key || '')
        if (!leftKey || !rightKey) return
        let rowIds = row.row_ids
        if (typeof rowIds === 'string') {
          try { rowIds = JSON.parse(rowIds) } catch { rowIds = [] }
        }
        const stats = {
          count: Number(row.transaction_count || 0),
          inAmount: Number(row.income_amount ?? 0),
          outAmount: Number(row.expense_amount ?? 0),
          rowIds: Array.isArray(rowIds) ? rowIds.slice(0, 200) : []
        }
        matrix[`${leftKey}|${rightKey}`] = stats
        matrix[`${rightKey}|${leftKey}`] = stats
      })
      mutualTransactionMatrix.value = matrix
    } catch (error: any) {
      logger.error('[Analysis] Mutual transaction analysis failed:', error)
      ElMessage.error(error?.message || '相互交易分析失败')
      mutualTransactionMatrix.value = {}
    } finally {
      mutualTransactionLoading.value = false
    }
  }

  return {
    mutualTransactionMinDegree,
    mutualTransactionLoading,
    mutualTransactionRows,
    mutualTransactionSubjects,
    runMutualTransactionAnalysis,
    openMutualTransactionDetail
  }
}
