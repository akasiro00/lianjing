import type { Ref } from 'vue'
import { useLocalDedicatedAnalysisPanels } from './useLocalDedicatedAnalysisPanels'
import { usePluginDedicatedAnalysisPanels } from './usePluginDedicatedAnalysisPanels'

interface UseDedicatedAnalysisPanelsOptions {
  caseId: Ref<string | number | undefined>
  selectedBankCards: Ref<string[]>
  selectedSubjectIds: Ref<Array<string | number>>
  selectedSubjects: Ref<any[]>
  activePlugin?: Ref<any>
  ensureDataSelected: () => boolean
  openTab: (tab: unknown) => void
}

export const useDedicatedAnalysisPanels = (options: UseDedicatedAnalysisPanelsOptions) => {
  const pluginPanels = usePluginDedicatedAnalysisPanels(options)
  const localPanels = useLocalDedicatedAnalysisPanels(options)

  return {
    ...pluginPanels,
    ...localPanels
  }
}