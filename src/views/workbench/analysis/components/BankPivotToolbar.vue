<template>
  <header class="pivot-toolbar">
    <div class="toolbar-label">
      <el-icon><DataAnalysis /></el-icon>
      <span>{{ title || '统计面板' }}</span>
      <span v-if="sourceRowCount > 0" class="toolbar-meta">范围 {{ sourceRowCount }} 条</span>
    </div>

    <div class="summary-meta">
      <span v-if="summaryTotalRows > 0">原始 {{ summaryTotalRows }} 条</span>
      <span v-if="summaryRowsCount > 0">{{ summaryDisplayLabel }} {{ summaryRowsCount }} 个</span>
    </div>
  </header>
</template>

<script setup lang="ts">
import { DataAnalysis } from '@element-plus/icons-vue'

defineProps<{
  title?: string
  sourceRowCount: number
  summaryTotalRows: number
  summaryRowsCount: number
  summaryDisplayLabel: string
}>()
</script>
