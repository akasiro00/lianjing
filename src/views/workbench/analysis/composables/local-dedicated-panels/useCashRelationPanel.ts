import { computed, onScopeDispose, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'

import { buildSelectedSubjectLookup } from '../../utils/analysisSelection'
import { createRowIdBankTransactionDetailTab } from '../../utils/analysisDrilldown'
import { openAnalysisDetailTab } from './detailTabs'
import type { LocalDedicatedAnalysisPanelOptions } from './types'

const PAGE_SIZE = 50

function plainStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.map(item => String(item ?? '').trim()).filter(Boolean)
    : []
}

export function buildCashRelationIpcPayload(input: {
  selectedCards: unknown[]
  subjects: any[]
  windowMode: unknown
  windowHours: unknown
  amountTolerance: unknown
  confidenceLevels: unknown
  enableCombination: unknown
}) {
  return {
    bankCards: input.selectedCards.map(card => String(card)),
    params: {
      windowMode: String(input.windowMode || 'after'),
      windowHours: Number(input.windowHours),
      amountTolerance: Number(input.amountTolerance),
      confidenceLevels: plainStringArray(input.confidenceLevels),
      enableCombination: Boolean(input.enableCombination)
    },
    selection: {
      subjects: input.subjects.map(subject => ({
        id: String(subject.id),
        type: ['person', 'company', 'bankCard', 'other'].includes(subject.type) ? subject.type : 'other',
        name: subject.name == null ? undefined : String(subject.name),
        bankCards: plainStringArray(subject.bankCards)
      }))
    }
  }
}

function parseRowIds(value: unknown): Array<string | number> {
  if (Array.isArray(value)) return value.slice(0, 200) as Array<string | number>
  if (typeof value !== 'string' || !value) return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.slice(0, 200) : []
  } catch {
    return []
  }
}

function toPanelRow(row: any, offset: number) {
  const minutes = Math.max(0, Number(row.time_diff_minutes || 0))
  return {
    ...row,
    index: offset + 1,
    relationType: row.relation_type,
    transferSubjectText: row.transfer_subject,
    transferCardText: row.transfer_card,
    transferTimeText: row.transfer_time,
    transferAmount: Number(row.transfer_amount || 0),
    transferOpponentText: row.transfer_opponent,
    cashSubjectText: row.cash_subject,
    cashCardText: row.cash_card,
    cashTimeText: row.cash_time,
    cashAmount: Number(row.cash_amount || 0),
    timeDiffText: `${minutes}分钟`,
    amountDiff: Number(row.amount_diff || 0),
    confidence: row.confidence,
    riskScore: Number(row.risk_score || 0),
    reasonText: row.reason,
    rowIds: parseRowIds(row.row_ids)
  }
}

export function useCashRelationPanel({
  caseId,
  selectedBankCards,
  selectedSubjects,
  ensureDataSelected,
  openTab
}: LocalDedicatedAnalysisPanelOptions) {
  const cashRelationLoading = ref(false)
  const cashRelationRows = ref<any[]>([])
  const cashRelationWindowMode = ref('after')
  const cashRelationWindowHours = ref(24)
  const cashRelationAmountTolerance = ref(100)
  const cashRelationConfidenceLevels = ref(['high', 'medium'])
  const cashRelationEnableCombination = ref(true)
  const cashRelationPage = ref(1)
  const cursorHistory = ref<Array<string | null>>([null])
  const nextCursor = ref<string | null>(null)
  const executionId = ref('')
  const datasetId = ref('')
  const cashRelationCanPrevious = computed(() => cashRelationPage.value > 1)
  const cashRelationCanNext = computed(() => Boolean(nextCursor.value))

  const cleanupExecution = async () => {
    const currentExecutionId = executionId.value
    executionId.value = ''
    datasetId.value = ''
    nextCursor.value = null
    cursorHistory.value = [null]
    cashRelationPage.value = 1
    if (currentExecutionId) await window.electronAPI.analysis.cleanupV1(currentExecutionId)
  }

  const loadPage = async (page: number) => {
    if (!executionId.value || !datasetId.value) return
    cashRelationLoading.value = true
    try {
      const cursor = cursorHistory.value[page - 1] ?? null
      const response = await window.electronAPI.analysis.getV1DatasetPage(
        executionId.value,
        datasetId.value,
        cursor,
        PAGE_SIZE
      )
      const payload = response?.data ?? response
      const pageRows = Array.isArray(payload?.rows) ? payload.rows : []
      cashRelationRows.value = pageRows.map((row: any, index: number) => (
        toPanelRow(row, (page - 1) * PAGE_SIZE + index)
      ))
      nextCursor.value = payload?.nextCursor || null
      cashRelationPage.value = page
      if (nextCursor.value) cursorHistory.value[page] = nextCursor.value
    } finally {
      cashRelationLoading.value = false
    }
  }

  const openCashRelationDetail = (row: any) => {
    openAnalysisDetailTab(
      openTab,
      createRowIdBankTransactionDetailTab({
        rowIds: row?.rowIds || [],
        tabId: `bank-detail-cash-relation-${row.index}-${Date.now()}`,
        title: `取现关联流水(${row.relationType})`,
        caseId: caseId.value,
        description: `${row.transferSubjectText} 与 ${row.cashSubjectText} 的取现关联流水`
      }),
      '当前关联结果缺少可钻取的流水ID'
    )
  }

  const runCashWithdrawalRelationAnalysis = async () => {
    if (!ensureDataSelected()) return

    const { selectedSubjects: scopedSubjects, cardOwnerMap } = buildSelectedSubjectLookup(
      selectedSubjects.value,
      selectedBankCards.value
    )
    const selectedCards = Array.from(cardOwnerMap.keys()).map(card => String(card))
    cashRelationRows.value = []

    if (scopedSubjects.length === 0 || selectedCards.length === 0) {
      ElMessage.warning('所选对象中没有可用于分析的银行卡')
      return
    }

    cashRelationLoading.value = true
    try {
      await cleanupExecution()
      const ipcPayload = buildCashRelationIpcPayload({
        selectedCards,
        subjects: scopedSubjects,
        windowMode: cashRelationWindowMode.value,
        windowHours: cashRelationWindowHours.value,
        amountTolerance: cashRelationAmountTolerance.value,
        confidenceLevels: cashRelationConfidenceLevels.value,
        enableCombination: cashRelationEnableCombination.value
      })
      const response = await window.electronAPI.analysis.runV1Plugin(
        'cash_withdrawal_relation',
        caseId.value as string | number,
        ipcPayload.bankCards,
        ipcPayload.params,
        ipcPayload.selection
      )
      if (response?.success === false) throw new Error(response.message || '取现关联分析失败')
      const payload = response?.data ?? response
      executionId.value = String(payload?.executionId || '')
      datasetId.value = String(payload?.result?.datasets?.find((item: any) => item.name === 'results')?.datasetId || '')
      if (!executionId.value || !datasetId.value) throw new Error('取现关联结果集不可用')
      cursorHistory.value = [null]
      await loadPage(1)
    } catch (error: any) {
      logger.error('[Analysis] Cash withdrawal relation analysis failed:', error)
      ElMessage.error(error?.message || '取现关联分析失败')
      cashRelationRows.value = []
      await cleanupExecution()
    } finally {
      cashRelationLoading.value = false
    }
  }

  const loadPreviousCashRelationPage = async () => {
    if (!cashRelationCanPrevious.value || cashRelationLoading.value) return
    await loadPage(cashRelationPage.value - 1)
  }

  const loadNextCashRelationPage = async () => {
    if (!cashRelationCanNext.value || cashRelationLoading.value) return
    await loadPage(cashRelationPage.value + 1)
  }

  onScopeDispose(() => {
    void cleanupExecution()
  })

  return {
    cashRelationLoading,
    cashRelationRows,
    cashRelationWindowMode,
    cashRelationWindowHours,
    cashRelationAmountTolerance,
    cashRelationConfidenceLevels,
    cashRelationEnableCombination,
    cashRelationPage,
    cashRelationCanPrevious,
    cashRelationCanNext,
    runCashWithdrawalRelationAnalysis,
    loadPreviousCashRelationPage,
    loadNextCashRelationPage,
    openCashRelationDetail
  }
}
