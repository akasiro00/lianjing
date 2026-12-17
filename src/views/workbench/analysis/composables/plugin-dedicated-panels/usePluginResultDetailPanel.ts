import type { Ref } from 'vue'

import { createRowIdBankTransactionDetailTab } from '../../utils/analysisDrilldown'
import type { OpenDedicatedDetailTab } from './types'

interface UsePluginResultDetailPanelOptions {
  caseId: Ref<string | number | undefined>
  activePlugin?: Ref<any>
  openDetailTab: OpenDedicatedDetailTab
}

export function usePluginResultDetailPanel({
  caseId,
  activePlugin,
  openDetailTab,
}: UsePluginResultDetailPanelOptions) {
  const openPluginResultDetail = ({ plugin, row }: { plugin?: any; row?: any }) => {
    const pluginName = plugin?.name || activePlugin?.value?.name || '分析'
    const pluginId = plugin?.id || activePlugin?.value?.id || 'plugin'

    openDetailTab(
      createRowIdBankTransactionDetailTab({
        rowIds: row?.rowIds || [],
        tabId: `bank-detail-plugin-${pluginId}-${Date.now()}`,
        title: `${pluginName}流水明细`,
        caseId: caseId.value,
        description: `${pluginName}结果关联流水`,
      }),
      '当前结果缺少可钻取的流水ID',
    )
  }

  return {
    openPluginResultDetail,
  }
}
