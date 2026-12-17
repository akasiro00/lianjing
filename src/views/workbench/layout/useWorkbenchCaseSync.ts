import { watch } from 'vue'
import type { RouteLocationNormalizedLoaded, Router } from 'vue-router'
import type { Case } from '@/stores/case'

interface WorkbenchCaseStore {
  cases: Case[]
  currentCase: Case | null
  currentCaseId: number | string | null
  fetchCases: () => Promise<void>
  setCurrentCaseId: (id: number | string | null) => void
}

interface UseWorkbenchCaseSyncOptions {
  router: Router
  route: RouteLocationNormalizedLoaded
  caseStore: WorkbenchCaseStore
  showCaseSwitcher: () => void | Promise<void>
  openInitialTab: (tab: string) => void
}

const firstQueryValue = (value: unknown) => {
  if (Array.isArray(value)) return value[0]
  return value
}

export function useWorkbenchCaseSync({
  router,
  route,
  caseStore,
  showCaseSwitcher,
  openInitialTab,
}: UseWorkbenchCaseSyncOptions) {
  const initializeWorkbench = async () => {
    if (caseStore.cases.length === 0) {
      await caseStore.fetchCases()
    }

    const urlCaseId = firstQueryValue(route.query.caseId)
    if (urlCaseId) {
      caseStore.setCurrentCaseId(Number(urlCaseId))
    } else if (caseStore.currentCaseId && caseStore.currentCase) {
      void router.replace({
        path: route.path,
        query: { ...route.query, caseId: String(caseStore.currentCaseId) },
      })
    } else {
      setTimeout(() => {
        void showCaseSwitcher()
      }, 500)
    }

    const initialTab = firstQueryValue(route.query.tab)
    if (initialTab) openInitialTab(String(initialTab))
  }

  watch(() => route.query.caseId, (newCaseId) => {
    const normalizedCaseId = firstQueryValue(newCaseId)
    if (normalizedCaseId && Number(normalizedCaseId) !== caseStore.currentCaseId) {
      caseStore.setCurrentCaseId(Number(normalizedCaseId))
    }
  })

  watch(() => caseStore.currentCaseId, (newId) => {
    if (newId && String(newId) !== firstQueryValue(route.query.caseId)) {
      void router.push({
        path: route.path,
        query: { ...route.query, caseId: String(newId) },
      })
    }
  })

  return {
    initializeWorkbench,
  }
}
