import { computed, ref, watch, type Ref } from 'vue'

interface UseAlgoConfigSelectionOptions {
  allPlugins: Ref<any[]>
  selectedAlgorithms: Ref<string[]>
  emitSelection: (value: string[]) => void
}

export function useAlgoConfigSelection({
  allPlugins,
  selectedAlgorithms,
  emitSelection,
}: UseAlgoConfigSelectionOptions) {
  const currentConfigPluginId = ref<string | null>(null)
  const currentConfigPlugin = computed(() => {
    return allPlugins.value.find(plugin => plugin.id === currentConfigPluginId.value)
  })
  const toggleAlgorithm = (id: string) => {
    emitSelection(selectedAlgorithms.value.includes(id) ? [] : [id])
  }

  const openConfig = (plugin: any) => {
    if (!selectedAlgorithms.value.includes(plugin.id)) {
      emitSelection([plugin.id])
    }
    currentConfigPluginId.value = plugin.id
  }

  const closeConfig = () => {
    currentConfigPluginId.value = null
  }

  watch(allPlugins, (plugins) => {
    if (selectedAlgorithms.value.some(id => !plugins.some(plugin => plugin.id === id))) emitSelection([])
  }, { immediate: true })

  return {
    currentConfigPluginId,
    currentConfigPlugin,
    toggleAlgorithm,
    openConfig,
    closeConfig,
  }
}
