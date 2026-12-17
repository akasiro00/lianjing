import { ref } from 'vue'
import {
  createWorkbenchHomeTab,
  createWorkbenchTab,
  type WorkbenchTab,
} from './workbenchTabRegistry'

export function useWorkbenchTabs() {
  const tabs = ref<WorkbenchTab[]>([createWorkbenchHomeTab()])
  const currentTabId = ref('dashboard')

  const openTab = (type: string, props: Record<string, any> = {}) => {
    const nextTab = createWorkbenchTab(type, props)
    if (!nextTab) return

    const existingTab = tabs.value.find(tab => tab.id === nextTab.id)
    if (existingTab) {
      if (props && Object.keys(props).length > 0) {
        existingTab.props = { ...existingTab.props, ...props }
      }
      currentTabId.value = nextTab.id
      return
    }

    tabs.value.push(nextTab)
    currentTabId.value = nextTab.id
  }

  const closeTab = (targetName: string | number) => {
    const tabsList = tabs.value
    let activeName = currentTabId.value

    if (activeName === targetName) {
      tabsList.forEach((tab, index) => {
        if (tab.id === targetName) {
          const nextTab = tabsList[index + 1] || tabsList[index - 1]
          if (nextTab) activeName = nextTab.id
        }
      })
    }

    currentTabId.value = activeName
    tabs.value = tabsList.filter(tab => tab.id !== targetName)
  }

  const handleOpenTabFromChild = (payload: any) => {
    openTab(payload.id, payload.props || {})
  }

  return {
    tabs,
    currentTabId,
    openTab,
    closeTab,
    handleOpenTabFromChild,
  }
}

