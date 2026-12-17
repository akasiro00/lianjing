import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import { ENTITY_DATA_CHANGED_EVENT } from '@/services/analysis/EntityService'

interface UseAnalysisWorkspaceLifecycleOptions {
  caseIdRef: Ref<string | number | undefined>
  entityStore: any
  subjectNodes: Ref<any[]>
  selectedSubjectIds: Ref<Array<string | number>>
  selectedCardNumbers: Ref<string[]>
  selectedSubjectNodes: Ref<any[]>
  bankPage: Ref<number>
  fetchBankData: () => unknown
  analyzing: Ref<boolean>
  tryLoadReport: (initial?: boolean) => Promise<unknown>
  showAnalysisConfig: Ref<boolean>
  refreshPlugins: () => unknown
}

export const useAnalysisWorkspaceLifecycle = ({
  caseIdRef,
  entityStore,
  subjectNodes,
  selectedSubjectIds,
  selectedCardNumbers,
  selectedSubjectNodes,
  bankPage,
  fetchBankData,
  analyzing,
  tryLoadReport,
  showAnalysisConfig,
  refreshPlugins
}: UseAnalysisWorkspaceLifecycleOptions) => {
  const handleSubjectChange = async () => {
    await tryLoadReport()
  }

  const handleRefreshSubjects = async () => {
    if (!caseIdRef.value) return

    await entityStore.refreshEntities(caseIdRef.value)
    const validIds = new Set(subjectNodes.value.map((node) => node.id))
    selectedSubjectIds.value = selectedSubjectIds.value.filter((id) => validIds.has(String(id)))
  }

  const handleEntityDataChanged = (event: Event) => {
    const changedCaseId = (event as CustomEvent<{ caseId?: string }>).detail?.caseId
    if (!caseIdRef.value || String(caseIdRef.value) !== String(changedCaseId || '')) return
    void entityStore.fetchEntities(caseIdRef.value)
  }

  watch(() => selectedSubjectIds.value.join('|'), async () => {
    if (selectedCardNumbers.value.length > 0) {
      const validCards = new Set(selectedSubjectNodes.value.flatMap((node) => node.bankCards))
      selectedCardNumbers.value = selectedCardNumbers.value.filter((card) => validCards.has(card))
    }

    await handleSubjectChange()
  })

  watch(() => [
    caseIdRef.value || '',
    selectedSubjectIds.value.join('|'),
    selectedCardNumbers.value.join('|')
  ].join('::'), () => {
    bankPage.value = 1
    fetchBankData()
  })

  watch(analyzing, async (newVal, oldVal) => {
    if (!newVal && oldVal) {
      await tryLoadReport()
      showAnalysisConfig.value = false
    }
  })

  onMounted(() => {
    window.addEventListener(ENTITY_DATA_CHANGED_EVENT, handleEntityDataChanged)
    refreshPlugins()
    if (caseIdRef.value) entityStore.fetchEntities(caseIdRef.value)
    tryLoadReport(true)
  })

  onBeforeUnmount(() => {
    window.removeEventListener(ENTITY_DATA_CHANGED_EVENT, handleEntityDataChanged)
  })

  return {
    handleRefreshSubjects
  }
}
