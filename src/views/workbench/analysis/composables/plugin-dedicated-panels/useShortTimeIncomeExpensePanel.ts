import { ref } from 'vue'

import { createRowIdBankTransactionDetailTab } from '../../utils/analysisDrilldown'
import type { PluginDedicatedPanelOptions } from './types'

export function useShortTimeIncomeExpensePanel({
  caseId,
  runDedicatedPlugin,
  openDetailTab,
}: PluginDedicatedPanelOptions) {
  const shortTimeWindowHours = ref(24)
  const shortTimeMinAmount = ref(1000)
  const shortTimeAmountTolerance = ref(100)
  const shortTimeMinRatio = ref(0.8)
  const shortTimeMaxRatio = ref(1.2)
  const shortTimeLoading = ref(false)
  const shortTimeRows = ref<any[]>([])

  const runShortTimeIncomeExpenseAnalysis = async () => {
    await runDedicatedPlugin({
      pluginId: 'short_time_income_expense',
      params: {
        windowHours: shortTimeWindowHours.value,
        minAmount: shortTimeMinAmount.value,
        amountTolerance: shortTimeAmountTolerance.value,
        minRatio: shortTimeMinRatio.value,
        maxRatio: shortTimeMaxRatio.value,
      },
      loading: shortTimeLoading,
      rows: shortTimeRows,
      failureMessage: '短时间收支分析失败',
      logLabel: 'Short-time income expense analysis',
    })
  }

  const openShortTimeDetail = (row: any) => {
    openDetailTab(
      createRowIdBankTransactionDetailTab({
        rowIds: row?.rowIds || [],
        tabId: `bank-detail-short-time-${row.index}-${Date.now()}`,
        title: `短时间收支流水(${row.accountName || row.cardNumber || '未知账号'})`,
        caseId: caseId.value,
        description: `${row.accountName || row.cardNumber || '未知账号'} 的短时间收入支出关联流水`,
      }),
      '当前结果缺少可钻取的流水ID',
    )
  }

  return {
    shortTimeWindowHours,
    shortTimeMinAmount,
    shortTimeAmountTolerance,
    shortTimeMinRatio,
    shortTimeMaxRatio,
    shortTimeLoading,
    shortTimeRows,
    runShortTimeIncomeExpenseAnalysis,
    openShortTimeDetail,
  }
}
