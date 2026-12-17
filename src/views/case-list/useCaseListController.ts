import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useCaseStore, type Case } from '@/stores/case'
import { useCaseAccess } from './composables/useCaseAccess'
import { useCaseActions, type PasswordModalMode } from './composables/useCaseActions'

export type CaseViewMode = 'grid' | 'list'

export function useCaseListController() {
  const router = useRouter()
  const caseStore = useCaseStore()

  const viewMode = ref<CaseViewMode>('grid')
  const filter = ref({ keyword: '' })

  const showNewCase = ref(false)
  const showEditCase = ref(false)
  const showImportCase = ref(false)
  const showExportCase = ref(false)
  const showPasswordModal = ref(false)
  const passwordModalMode = ref<PasswordModalMode>('set')
  const currentCase = ref<Case | null>(null)

  const cases = computed(() => caseStore.cases || [])
  const loading = computed(() => caseStore.loading)

  const search = () => {
    void caseStore.fetchCases({ caseName: filter.value.keyword })
  }

  const refresh = () => {
    search()
  }

  const setViewMode = (mode: CaseViewMode) => {
    viewMode.value = mode
  }

  const selectCase = (caseItem: Case) => {
    currentCase.value = caseItem
  }

  const openNewCaseModal = () => {
    showNewCase.value = true
  }

  const openImportCaseModal = () => {
    showImportCase.value = true
  }

  const openEditCaseModal = () => {
    showEditCase.value = true
  }

  const openExportCaseModal = () => {
    showExportCase.value = true
  }

  const openPasswordModal = (mode: PasswordModalMode) => {
    passwordModalMode.value = mode
    showPasswordModal.value = true
  }

  const { checkAccess, clearCaseAccess } = useCaseAccess()

  const { handleImport, handleAnalyze, handleCommand } = useCaseActions({
    router,
    caseStore,
    checkAccess,
    refresh,
    selectCase,
    openEditCaseModal,
    openExportCaseModal,
    openPasswordModal,
  })

  const handlePasswordSuccess = () => {
    clearCaseAccess(currentCase.value?.id)
    refresh()
    ElMessage.success('密码操作成功')
  }

  onMounted(() => {
    void caseStore.fetchCases()
  })

  return {
    viewMode,
    filter,
    showNewCase,
    showEditCase,
    showImportCase,
    showExportCase,
    showPasswordModal,
    passwordModalMode,
    currentCase,
    cases,
    loading,
    search,
    refresh,
    setViewMode,
    openNewCaseModal,
    openImportCaseModal,
    handleImport,
    handleAnalyze,
    handleCommand,
    handlePasswordSuccess,
  }
}
