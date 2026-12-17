import { ref } from 'vue'

import { createRowIdBankTransactionDetailTab } from '../../utils/analysisDrilldown'
import type { PluginDedicatedPanelOptions } from './types'

export function useAccountAppearPanel({
  caseId,
  runDedicatedPlugin,
  openDetailTab,
}: PluginDedicatedPanelOptions) {
  const accountAppearAnchorDate = ref('')
  const accountAppearDaysAfter = ref(0)
  const accountAppearStatus = ref('all')
  const accountAppearMinCount = ref(1)
  const accountAppearMinAmount = ref(0)
  const accountAppearLoading = ref(false)
  const accountAppearRows = ref<any[]>([])

  const runAccountAppearDisappearAnalysis = async () => {
    await runDedicatedPlugin({
      pluginId: 'account_appear_disappear',
      params: {
        anchorDate: accountAppearAnchorDate.value || '',
        daysAfter: accountAppearDaysAfter.value,
        status: accountAppearStatus.value,
        minCount: accountAppearMinCount.value,
        minAmount: accountAppearMinAmount.value,
      },
      loading: accountAppearLoading,
      rows: accountAppearRows,
      failureMessage: '新增消失账号分析失败',
      logLabel: 'Account appear/disappear analysis',
    })
  }

  const openAccountAppearDetail = (row: any) => {
    openDetailTab(
      createRowIdBankTransactionDetailTab({
        rowIds: row?.rowIds || [],
        tabId: `bank-detail-account-appear-${row.status}-${row.index}-${Date.now()}`,
        title: `${row.statusLabel || '账号'}流水(${row.accountName || row.cardNumber || '未知账号'})`,
        caseId: caseId.value,
        description: `${row.accountName || row.cardNumber || '未知账号'} 的完整交易流水，共 ${row.transactionCount} 笔`,
      }),
      '当前账号缺少可钻取的流水ID',
    )
  }

  return {
    accountAppearAnchorDate,
    accountAppearDaysAfter,
    accountAppearStatus,
    accountAppearMinCount,
    accountAppearMinAmount,
    accountAppearLoading,
    accountAppearRows,
    runAccountAppearDisappearAnalysis,
    openAccountAppearDetail,
  }
}
