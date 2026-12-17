<template>
  <div class="money-flow-chart-wrapper">
    <div class="money-flow-sankey-region">
      <MoneyFlowSankey
        ref="sankeyRef"
        :data="data"
        :height="chartHeight"
        @node-click="$emit('node-click', $event)"
        @link-contextmenu="$emit('link-contextmenu', $event)"
        @link-click="$emit('link-click', $event)"
      />

      <MoneyFlowHeightControl
        :model-value="chartHeight"
        @update:model-value="$emit('update:chartHeight', $event)"
      />
    </div>

    <div class="money-flow-heatmap-region">
      <TransactionHeatmap
        :data="timelineData"
        :account="selectedAccount"
        :display-name="selectedDisplayName"
        :loading="timelineLoading"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import MoneyFlowSankey from '../../analysis/MoneyFlowSankey.vue'
import TransactionHeatmap from '../../analysis/TransactionHeatmap.vue'
import MoneyFlowHeightControl from './MoneyFlowHeightControl.vue'
import type { MoneyFlowChartData, MoneyFlowLinkEvent, MoneyFlowNode } from '@/types/moneyFlow'

defineProps<{
  data: MoneyFlowChartData | null
  chartHeight?: number
  timelineData: any[] | null
  selectedAccount: string
  selectedDisplayName: string
  timelineLoading: boolean
}>()

defineEmits<{
  'update:chartHeight': [value: number | undefined]
  'node-click': [node: MoneyFlowNode]
  'link-contextmenu': [params: MoneyFlowLinkEvent]
  'link-click': [params: MoneyFlowLinkEvent]
}>()

const sankeyRef = ref<any>()

defineExpose({
  highlightLink(source: string, target: string) {
    sankeyRef.value?.highlightLink?.(source, target)
  },
})
</script>
