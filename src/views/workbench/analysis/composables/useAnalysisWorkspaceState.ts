import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useEntityStore } from '@/stores/entity'

export function useAnalysisWorkspaceState() {
  const route = useRoute()
  const entityStore = useEntityStore()

  const allSubjects = computed(() => entityStore.entities || [])
  const caseIdRef = computed<string | number | undefined>(() => {
    const caseId = route.query.caseId
    if (Array.isArray(caseId)) return caseId[0] || undefined
    return caseId || undefined
  })

  const algorithmPanelCollapsed = ref(false)
  const subjectPanelCollapsed = ref(false)
  const activeView = ref('overview')
  const activeToolKey = ref('')
  const activeAnalysisPlugin = ref<any>(null)
  const rightPanelMode = ref('bank')
  const showImportModal = ref(false)

  const rightPanelOptions = [
    { label: '银行卡信息', value: 'bank' },
    { label: '分析结果', value: 'report' },
  ]

  return {
    route,
    entityStore,
    allSubjects,
    caseIdRef,
    algorithmPanelCollapsed,
    subjectPanelCollapsed,
    activeView,
    activeToolKey,
    activeAnalysisPlugin,
    rightPanelMode,
    showImportModal,
    rightPanelOptions,
  }
}
