<template>
  <div class="transaction-heatmap">
    <div class="transaction-heatmap-header">
      <div class="transaction-heatmap-title">
        <span>交易时序分析</span>
        <span class="transaction-heatmap-subtitle">
          {{ account ? `${account} (${displayLabel})` : '请选择节点' }}
        </span>
      </div>
      <div v-if="account" class="transaction-heatmap-controls">
        <el-radio-group v-model="mode" size="small">
          <el-radio-button label="amount">金额</el-radio-button>
          <el-radio-button label="count">笔数</el-radio-button>
        </el-radio-group>
      </div>
    </div>

    <div v-if="loading" class="transaction-heatmap-loading">
      <el-icon class="is-loading"><Loading /></el-icon>
      <span>加载中...</span>
    </div>

    <div ref="chartRef" class="transaction-heatmap-chart"></div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { Loading } from '@element-plus/icons-vue'
import { useTransactionHeatmapChart } from './composables/useTransactionHeatmapChart'
import type {
  TransactionHeatmapMode,
  TransactionHeatmapRow,
} from './utils/transactionHeatmapChart'

const props = withDefaults(defineProps<{
  data: TransactionHeatmapRow[] | null
  account?: string
  displayName?: string
  loading?: boolean
}>(), {
  account: '',
  displayName: '',
  loading: false,
})

const mode = ref<TransactionHeatmapMode>('amount')
const chartRef = ref<HTMLElement | null>(null)
const displayLabel = computed(() => props.displayName || props.account)

useTransactionHeatmapChart({
  chartRef,
  data: toRef(props, 'data'),
  mode,
})
</script>
