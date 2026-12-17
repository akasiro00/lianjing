<template>
  <div class="config-mode">
    <div class="config-layout">
      <div class="store-header">
        <div class="header-content">
          <h3>算法 & 配置</h3>
          <p>选择一个算法并配置本次分析参数</p>
        </div>
      </div>

      <div class="algo-grid-container">
        <div class="algo-grid">
          <AlgorithmCard
            v-for="plugin in allPlugins"
            :key="plugin.id"
            :plugin="plugin"
            :icon="getPluginIcon(plugin.id)"
            :selected="selectedAlgorithms.includes(plugin.id)"
            :configuring="currentConfigPluginId === plugin.id"
            @toggle="toggleAlgorithm"
            @configure="openConfig"
          />
        </div>
      </div>

      <div class="bottom-action-bar">
        <div class="selected-count">
          {{ selectedAlgorithms.length ? '已选择 1 个算法' : '请选择一个算法' }}
        </div>
        <button class="btn-start-analysis" :disabled="analyzing || selectedAlgorithms.length === 0" @click="startAnalysis">
          <span v-if="analyzing" class="spinner-sm"></span>
          <span v-else>打开分析</span>
        </button>
      </div>

      <AlgorithmConfigDrawer
        :plugin="currentConfigPlugin"
        :model-value="currentConfigPlugin ? currentParams[currentConfigPlugin.id] : undefined"
        @close="closeConfig"
        @update-param="(pluginId, value) => $emit('update-single-param', pluginId, value)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, toRef } from 'vue'
import AlgorithmCard from './components/AlgorithmCard.vue'
import AlgorithmConfigDrawer from './components/AlgorithmConfigDrawer.vue'
import { useAlgoConfigSelection } from './composables/useAlgoConfigSelection'
import { getPluginIcon } from './utils/pluginPresentation'

const props = withDefaults(defineProps<{
  allPlugins?: any[]
  selectedAlgorithms?: string[]
  analyzing?: boolean
  currentParams?: Record<string, any>
}>(), {
  allPlugins: () => [],
  selectedAlgorithms: () => [],
  analyzing: false,
  currentParams: () => ({}),
})

const emit = defineEmits<{
  'update:selectedAlgorithms': [value: string[]]
  'update-single-param': [pluginId: string, value: any]
  'open-tool': [toolId: string]
}>()

const selectedAlgorithms = computed(() => props.selectedAlgorithms || [])
const {
  currentConfigPluginId,
  currentConfigPlugin,
  toggleAlgorithm,
  openConfig,
  closeConfig,
} = useAlgoConfigSelection({
  allPlugins: toRef(props, 'allPlugins'),
  selectedAlgorithms,
  emitSelection: value => emit('update:selectedAlgorithms', value),
})

const startAnalysis = () => {
  const pluginId = selectedAlgorithms.value[0]
  if (pluginId) emit('open-tool', pluginId)
}
</script>
