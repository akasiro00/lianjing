import type { Ref } from 'vue'

export interface LocalDedicatedAnalysisPanelOptions {
  caseId: Ref<string | number | undefined>
  selectedBankCards: Ref<string[]>
  selectedSubjects: Ref<any[]>
  ensureDataSelected: () => boolean
  openTab: (tab: unknown) => void
}
