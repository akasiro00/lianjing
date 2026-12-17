import { computed, inject, type ComputedRef } from 'vue'
import { useTheme } from '@/utils/theme'
import { useSystemOperations } from '@/composables/useSystemOperations'
import { workbenchNavGroups, type WorkbenchNavItem } from './workbenchHeaderNav'

export interface WorkbenchHeaderCase {
  case_name?: string
  name?: string
  [key: string]: unknown
}

const injectRequired = <T>(key: string): T => {
  const value = inject<T>(key)
  if (!value) throw new Error(`[WorkbenchHeader] Missing injection: ${key}`)
  return value
}

export function useWorkbenchHeader() {
  const currentCase = injectRequired<ComputedRef<WorkbenchHeaderCase | null>>('currentCase')
  const currentCaseId = injectRequired<ComputedRef<number | string | null>>('currentCaseId')
  const showCaseSwitcher = injectRequired<() => void | Promise<void>>('showCaseSwitcher')
  const openTab = injectRequired<(id: string, props?: any) => void>('openTab')
  const { currentTheme, toggleTheme } = useTheme()
  const { rebuildIndex } = useSystemOperations()

  const currentThemeLabel = computed(() => {
    switch (currentTheme.value) {
      case 'dark':
        return '深色模式'
      case 'light':
        return '浅色模式'
      case 'bright':
        return '亮色模式'
      default:
        return '未知'
    }
  })

  const handleRebuildIndex = () => {
    void rebuildIndex((currentCaseId.value ?? null) as number | null)
  }

  const handleNavSelect = (item: WorkbenchNavItem) => {
    if (item.action === 'rebuildIndex') {
      handleRebuildIndex()
      return
    }

    if (item.tabId) openTab(item.tabId)
  }

  return {
    currentCase,
    currentTheme,
    currentThemeLabel,
    navGroups: workbenchNavGroups,
    showCaseSwitcher,
    toggleTheme,
    handleNavSelect
  }
}
