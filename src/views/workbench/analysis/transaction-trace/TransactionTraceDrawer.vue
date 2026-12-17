<template>
  <el-drawer
    :model-value="modelValue"
    title="交易详情"
    direction="rtl"
    size="30%"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <el-descriptions v-if="selectedNode" :column="1" border>
      <el-descriptions-item label="户名">
        {{ selectedNode.display_name || selectedNode.display_label || selectedNode.name }}
      </el-descriptions-item>
      <el-descriptions-item label="卡号">
        {{ selectedNode.display_card || selectedNode.id }}
      </el-descriptions-item>
      <el-descriptions-item label="金额">
        {{ formatTraceAmount(selectedNode.amount) }}
      </el-descriptions-item>
      <el-descriptions-item label="时间">
        {{ formatDate(selectedNode.transaction_time || selectedNode.time) }}
      </el-descriptions-item>
      <el-descriptions-item label="类型">
        {{ selectedNode.type }}
      </el-descriptions-item>
    </el-descriptions>

    <div class="transaction-trace-drawer-actions">
      <div class="transaction-trace-time-window">
        <span>时间窗口:</span>
        <el-input-number
          :model-value="timeWindow"
          :min="1"
          :max="720"
          size="small"
          class="transaction-trace-time-input"
          @update:model-value="$emit('update:timeWindow', Number($event || 1))"
        />
        <span>小时</span>
      </div>
      <div class="transaction-trace-action-buttons">
        <el-button type="primary" :disabled="!selectedNode" @click="$emit('trace-source')">
          向上追踪 (来源)
        </el-button>
        <el-button type="success" :disabled="!selectedNode" @click="$emit('trace-target')">
          向下追踪 (去向)
        </el-button>
      </div>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { formatDate } from '@/utils'
import type { WorkbenchGraphNode } from '@/views/workbench/components/relationship-graph/types'
import { formatTraceAmount } from './transactionTraceGraph'

defineProps<{
  modelValue: boolean
  selectedNode: WorkbenchGraphNode | null
  timeWindow: number
}>()

defineEmits<{
  'update:modelValue': [value: boolean]
  'update:timeWindow': [value: number]
  'trace-source': []
  'trace-target': []
}>()
</script>
