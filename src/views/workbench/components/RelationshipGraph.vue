<template>
  <div class="workbench-relationship-graph">
      <div class="workbench-relationship-graph__controls">
          <el-radio-group v-model="currentLayout" size="small" @change="handleLayoutChange">
              <el-radio-button label="force">力导向</el-radio-button>
              <el-radio-button label="circular">环形布局</el-radio-button>
          </el-radio-group>
          <el-button size="small" :type="isPathMode ? 'primary' : 'default'" @click="togglePathMode">
              {{ isPathMode ? '退出路径查找' : '路径查找模式' }}
          </el-button>
          <div v-if="isPathMode" class="workbench-relationship-graph__path-hint">
              {{ pathHint }}
          </div>
      </div>
      <div ref="chartRef" class="workbench-relationship-graph__canvas"></div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'
import { buildWorkbenchRelationshipGraphOption } from './relationship-graph/relationshipGraphOptions'
import { useWorkbenchRelationshipGraphChart } from './relationship-graph/useWorkbenchRelationshipGraphChart'
import { useWorkbenchRelationshipPathMode } from './relationship-graph/useWorkbenchRelationshipPathMode'
import type {
  WorkbenchGraphData,
  WorkbenchGraphLayout,
  WorkbenchGraphNode,
} from './relationship-graph/types'

const props = withDefaults(defineProps<{
  data?: WorkbenchGraphData
}>(), {
  data: () => ({ nodes: [], edges: [] }),
})

const emit = defineEmits<{
  (event: 'expand-node', nodeId: string): void
  (event: 'node-dblclick', node: WorkbenchGraphNode): void
}>()

const chartRef = ref<HTMLElement | null>(null)
const currentLayout = ref<WorkbenchGraphLayout>('force')
let updateGraph = () => {}

const {
  isPathMode,
  pathStart,
  pathEnd,
  pathHint,
  togglePathMode,
  handlePathSelection,
} = useWorkbenchRelationshipPathMode({
  requestUpdate: () => updateGraph(),
})

const chart = useWorkbenchRelationshipGraphChart({
  chartRef,
  buildOption: () => buildWorkbenchRelationshipGraphOption({
    data: props.data,
    layout: currentLayout.value,
    pathStart: pathStart.value,
    pathEnd: pathEnd.value,
  }),
  onNodeClick: (node) => {
    if (isPathMode.value) {
      handlePathSelection(node)
    }
  },
  onNodeDoubleClick: (node) => {
    logger.debug('[Graph] Double Click:', node)
    emit('node-dblclick', node)
    emit('expand-node', String(node.id))
    ElMessage.info(`正在扩展节点: ${node.name}`)
  },
  onNodeContextMenu: (node) => {
    logger.debug('[Graph] Right Click:', node)
  },
})

updateGraph = chart.updateChart

const handleLayoutChange = (layout: string | number | boolean | undefined) => {
  currentLayout.value = layout === 'circular' ? 'circular' : 'force'
  updateGraph()
}

onMounted(() => {
  chart.initChart()
})

watch(() => props.data, () => {
  updateGraph()
}, { deep: true })
</script>
