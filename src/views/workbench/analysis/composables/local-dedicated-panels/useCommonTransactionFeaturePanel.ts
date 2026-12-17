import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'

import {
  buildCommonTransactionFeatureRows,
  buildSelectedCardOwnerMap
} from '../../utils/analysisSelection'
import { createBankTransactionDetailTab } from '../../utils/analysisDrilldown'
import { useLocalBankAnalysisRunner } from '../useLocalBankAnalysisRunner'
import type { LocalDedicatedAnalysisPanelOptions } from './types'

export function useCommonTransactionFeaturePanel({
  caseId,
  selectedBankCards,
  selectedSubjects,
  ensureDataSelected,
  openTab
}: LocalDedicatedAnalysisPanelOptions) {
  const commonFeatureDimension = ref('card_number')
  const commonFeatureField = ref('opponent_name')
  const commonFeatureMinDegree = ref(2)
  const commonFeatureLoading = ref(false)
  const commonFeatureRows = ref<any[]>([])
  const commonFeatureMaxDegree = computed(() => Math.max(2, selectedSubjects.value.length))
  const { runLocalBankAnalysis } = useLocalBankAnalysisRunner()

  const runCommonTransactionAnalysis = async () => {
    if (!ensureDataSelected()) return

    const ownerMap = buildSelectedCardOwnerMap(selectedSubjects.value, selectedBankCards.value)
    const cards = Array.from(ownerMap.keys())
    if (cards.length === 0) {
      commonFeatureRows.value = []
      ElMessage.warning('所选数据中没有可用于分析的银行卡')
      return
    }

    await runLocalBankAnalysis({
      caseId: caseId.value,
      cards,
      loading: commonFeatureLoading,
      failureMessage: '共同交易特征分析失败',
      logLabel: 'Common transaction feature',
      onRows: (rows) => {
        commonFeatureRows.value = buildCommonTransactionFeatureRows(rows, ownerMap, {
          dimension: commonFeatureDimension.value,
          field: commonFeatureField.value,
          minDegree: commonFeatureMinDegree.value
        })
      },
      onError: () => {
        commonFeatureRows.value = []
      }
    })
  }

  const openCommonFeatureDetail = (row: any) => {
    openTab(createBankTransactionDetailTab({
      tabId: `bank-detail-${row.cardNumber}-${row.commonValue}-${Date.now()}`,
      title: `交易流水(${row.subjectName}-${row.commonValue})`,
      caseId: caseId.value,
      filters: {
        card_number: [row.cardNumber],
        [commonFeatureField.value]: [row.commonValue]
      },
      description: `${row.subjectName} ${row.cardNumber} 中 ${row.commonValue} 的完整交易流水`
    }))
  }

  return {
    commonFeatureDimension,
    commonFeatureField,
    commonFeatureMinDegree,
    commonFeatureMaxDegree,
    commonFeatureLoading,
    commonFeatureRows,
    runCommonTransactionAnalysis,
    openCommonFeatureDetail
  }
}
