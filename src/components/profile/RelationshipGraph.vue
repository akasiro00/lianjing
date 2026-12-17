<template>
  <div class="profile-relationship-graph">
    <div ref="graphContainer" class="profile-relationship-graph__canvas"></div>

    <div class="profile-relationship-graph__controls">
      <div class="profile-relationship-graph__control-group">
        <span class="profile-relationship-graph__label">路径查找模式</span>
        <el-switch v-model="isPathMode" @change="handleModeChange" />
      </div>
      <div v-if="isPathMode" class="profile-relationship-graph__control-group">
        <el-button size="small" @click="resetPath">重置路径</el-button>
      </div>
      <div v-if="isPathMode" class="profile-relationship-graph__status">
        {{ pathStatusText }}
      </div>
    </div>

    <div v-if="hasTimeData" class="profile-relationship-graph__time-control">
      <div class="profile-relationship-graph__slider-label">
        时间演变: {{ formatDate(timeRange[0]) }} - {{ formatDate(timeRange[1]) }}
      </div>
      <el-slider
        v-model="timeRange"
        range
        :min="minTime"
        :max="maxTime"
        :format-tooltip="formatDate"
        @input="handleTimeChange"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { buildRelationshipGraphOption } from './relationship-graph/relationshipGraphOptions'
import { useRelationshipGraphChart } from './relationship-graph/useRelationshipGraphChart'
import { useRelationshipPathMode } from './relationship-graph/useRelationshipPathMode'
import { useRelationshipTimeRange } from './relationship-graph/useRelationshipTimeRange'
import type { RelationshipGraphData, RelationshipNode } from './relationship-graph/types'

const props = withDefaults(defineProps<{
  data?: RelationshipGraphData
  caseId: number | string
}>(), {
  data: () => ({ nodes: [], edges: [] }),
})

const emit = defineEmits<{
  (event: 'node-click', nodeId: string | number): void
  (event: 'expand-node', node: RelationshipNode): void
}>()

const graphContainer = ref<HTMLElement | null>(null)
let updateGraph = () => {}

const {
  isPathMode,
  pathStart,
  pathEnd,
  pathData,
  pathStatusText,
  resetPath,
  handleModeChange,
  handlePathSelection,
} = useRelationshipPathMode({
  caseId: () => props.caseId,
  requestUpdate: () => updateGraph(),
})

const {
  minTime,
  maxTime,
  timeRange,
  hasTimeData,
  formatDate,
  initTimeRange,
  getFilteredEdges,
  handleTimeChange,
} = useRelationshipTimeRange({
  getData: () => props.data,
  requestUpdate: () => updateGraph(),
})

const chart = useRelationshipGraphChart({
  containerRef: graphContainer,
  buildOption: () => buildRelationshipGraphOption({
    data: props.data,
    edges: getFilteredEdges(),
    isPathMode: isPathMode.value,
    pathStart: pathStart.value,
    pathEnd: pathEnd.value,
    pathData: pathData.value,
  }),
  onNodeClick: (node) => {
    if (isPathMode.value) {
      void handlePathSelection(node)
      return
    }

    emit('node-click', node.id)
  },
})

updateGraph = chart.updateChart

watch(() => props.data, () => {
  initTimeRange()
  updateGraph()
}, { deep: true })

onMounted(() => {
  initTimeRange()
  chart.initChart()
})

defineExpose({
  getChartImage: chart.getChartImage,
})
</script>
