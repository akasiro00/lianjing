<template>
  <div class="sankey-container" :style="{ height: containerHeight }">
    <div class="sankey-view-controls">
      <el-radio-group v-model="chartType" size="small" @change="handleTypeChange">
        <el-radio-button label="sankey">桑基图</el-radio-button>
        <el-radio-button label="graph">关系网</el-radio-button>
      </el-radio-group>
      <el-button 
        :icon="Download"
        circle 
        size="small" 
        class="sankey-export-button"
        title="导出图片" 
        @click="exportImage"
      />
    </div>
    <div ref="chartRef" class="sankey-chart"></div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { ElRadioGroup, ElRadioButton, ElButton, ElMessage } from 'element-plus'
import { Download } from '@element-plus/icons-vue'
import { useMoneyFlowSankeyChart } from './money-flow-sankey/useMoneyFlowSankeyChart'
import type { MoneyFlowChartData, MoneyFlowLinkEvent, MoneyFlowNode } from '@/types/moneyFlow'
import type { MoneyFlowSankeyChartType } from './utils/moneyFlowSankeyData'

const props = defineProps<{
  data: MoneyFlowChartData | null
  height?: number
}>()

const emit = defineEmits<{
  'node-click': [node: MoneyFlowNode]
  'link-contextmenu': [params: MoneyFlowLinkEvent]
  'link-click': [params: MoneyFlowLinkEvent]
}>()

const chartRef = ref<HTMLElement | null>(null)
const chartType = ref<MoneyFlowSankeyChartType>('sankey')

const containerHeight = computed(() => {
  if (props.height) return `${props.height}px`
  return '100%'
})

const chart = useMoneyFlowSankeyChart({
  chartRef,
  chartType,
  getData: () => props.data,
  onNodeClick: node => emit('node-click', node),
  onLinkClick: params => emit('link-click', params),
  onLinkContextMenu: params => emit('link-contextmenu', params),
  onExportError: () => ElMessage.error('导出图片失败'),
})

watch(containerHeight, () => {
  nextTick(() => {
    chart.resizeChart()
  })
})

const handleTypeChange = () => {
  chart.renderChart()
}

const exportImage = () => {
  chart.exportImage()
}

defineExpose({
  highlightLink: chart.highlightLink,
  getChartImage: chart.getChartImage,
})

watch(() => props.data, (data) => {
  if (data) {
    nextTick(() => {
      chart.renderChart()
    })
  }
}, { deep: true })

onMounted(() => {
  chart.initChart()
})
</script>
