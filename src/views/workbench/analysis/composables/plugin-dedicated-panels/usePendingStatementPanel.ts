import { ref } from 'vue'

import { createRowIdBankTransactionDetailTab } from '../../utils/analysisDrilldown'
import type { PluginDedicatedPanelOptions } from './types'

export function usePendingStatementPanel({
  caseId,
  runDedicatedPlugin,
  openDetailTab,
}: PluginDedicatedPanelOptions) {
  const pendingStatementKeywords = ref('')
  const pendingStatementMinCount = ref(100)
  const pendingStatementMinAmount = ref(0)
  const pendingStatementLoading = ref(false)
  const pendingStatementRows = ref<any[]>([])
  const pendingStatementPage = ref(1)

  const runPendingStatementAnalysis = async () => {
    await runDedicatedPlugin({
      pluginId: 'pending_statement',
      params: {
        keywords: pendingStatementKeywords.value,
        minCount: pendingStatementMinCount.value,
        minAmount: pendingStatementMinAmount.value,
      },
      loading: pendingStatementLoading,
      rows: pendingStatementRows,
      failureMessage: '待调单分析失败',
      logLabel: 'Pending statement analysis',
    })
  }

  const openPendingStatementDetail = (row: any) => {
    openDetailTab(
      createRowIdBankTransactionDetailTab({
        rowIds: row?.rowIds || [],
        tabId: `bank-detail-pending-${row.index}-${Date.now()}`,
        title: `待调单流水(${row.opponentName || row.opponentAccount || '未知对方'})`,
        caseId: caseId.value,
        description: `${row.opponentName || row.opponentAccount || '未知对方'} 相关交易流水，共 ${row.transactionCount} 笔`,
      }),
      '当前结果缺少可钻取的流水ID',
    )
  }

  return {
    pendingStatementKeywords,
    pendingStatementMinCount,
    pendingStatementMinAmount,
    pendingStatementLoading,
    pendingStatementRows,
    pendingStatementPage,
    runPendingStatementAnalysis,
    openPendingStatementDetail,
  }
}
