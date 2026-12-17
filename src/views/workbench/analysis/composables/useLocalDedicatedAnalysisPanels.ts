import type { LocalDedicatedAnalysisPanelOptions } from './local-dedicated-panels/types'
import { useCashRelationPanel } from './local-dedicated-panels/useCashRelationPanel'
import { useCommonTransactionFeaturePanel } from './local-dedicated-panels/useCommonTransactionFeaturePanel'
import { useMutualTransactionPanel } from './local-dedicated-panels/useMutualTransactionPanel'

export const useLocalDedicatedAnalysisPanels = (options: LocalDedicatedAnalysisPanelOptions) => {
  const commonFeaturePanel = useCommonTransactionFeaturePanel(options)
  const mutualTransactionPanel = useMutualTransactionPanel(options)
  const cashRelationPanel = useCashRelationPanel(options)

  return {
    ...commonFeaturePanel,
    ...mutualTransactionPanel,
    ...cashRelationPanel
  }
}
