import type { Ref } from 'vue'
import { getToolKey } from '../utils/analysisFormatters'

interface UseAnalysisToolNavigationOptions {
  activeView: Ref<string>
  activeToolKey: Ref<string>
  activeAnalysisPlugin: Ref<any>
  showAnalysisConfig: Ref<boolean>
  rightPanelMode: Ref<string>
  ensureAnalysisDataSelected: () => boolean
}

export function useAnalysisToolNavigation(options: UseAnalysisToolNavigationOptions) {
  const handleActiveViewUpdate = (viewId: string) => {
    if (!options.ensureAnalysisDataSelected()) return

    options.activeView.value = viewId
    options.activeToolKey.value = ''
    options.activeAnalysisPlugin.value = null
    options.showAnalysisConfig.value = false
    options.rightPanelMode.value = 'report'
  }

  const handlePluginSelect = (plugin: any) => {
    if (!options.ensureAnalysisDataSelected()) return

    const id = plugin.id || plugin.type || plugin.pluginId
    options.activeView.value = id
    options.activeToolKey.value = getToolKey(plugin)
    options.activeAnalysisPlugin.value = plugin
    options.showAnalysisConfig.value = false
    options.rightPanelMode.value = 'report'
  }

  function handleOpenTool(_toolId: string) {
    // Reserved for opening independent analysis tools from algorithm configuration.
  }

  return {
    handleActiveViewUpdate,
    handlePluginSelect,
    handleOpenTool,
  }
}
