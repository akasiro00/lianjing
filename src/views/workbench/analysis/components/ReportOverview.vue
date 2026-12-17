<template>
  <div class="report-overview-dashboard">
    <div class="report-header-row">
      <div class="report-meta">
        <span class="meta-item">📅 分析时间: {{ formatTime(report.createdAt) }}</span>
        <span class="meta-item">👤 对象: {{ report.subjectName || '全量数据' }}</span>
        <span class="meta-item">🔢 算法: {{ report.results.length }} 个</span>
      </div>
      <div class="report-actions">
        <button class="report-export-btn" :disabled="exporting" @click="$emit('export')">
          <span v-if="!exporting">📄 导出报告 (PDF)</span>
          <span v-else>正在生成...</span>
        </button>
      </div>
    </div>

    <div class="report-summary-cards">
      <div class="report-summary-card danger">
        <div class="value">{{ stats.danger }}</div>
        <div class="label">高风险异常</div>
      </div>
      <div class="report-summary-card warning">
        <div class="value">{{ stats.warning }}</div>
        <div class="label">中风险异常</div>
      </div>
      <div class="report-summary-card info">
        <div class="value">{{ stats.total }}</div>
        <div class="label">检测条目数</div>
      </div>
    </div>

    <div class="report-results-list">
      <h3>🔍 分析结果详情</h3>
      <div
        v-for="result in report.results"
        :key="result.type || result.pluginId || result.pluginName"
        class="report-result-item"
        @click="$emit('select-detail', result)"
      >
        <div class="report-result-header">
          <span class="report-result-title">{{ result.pluginName }}</span>
          <div class="report-result-actions">
            <span class="report-result-time">{{ result.meta?.duration }}ms</span>
            <button class="report-view-btn" title="查看详情">👉</button>
          </div>
        </div>
        <div class="report-result-summary">
          {{ getSummary(result) }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface ReportResult {
  type?: string
  pluginId?: string
  pluginName?: string
  resultCount?: number
  data?: any
  meta?: {
    duration?: number
  }
}

interface ReportModel {
  createdAt: string
  subjectName?: string
  results: ReportResult[]
}

defineProps<{
  report: ReportModel
  stats: {
    danger: number
    warning: number
    total: number
  }
  exporting: boolean
}>()

defineEmits<{
  (event: 'export'): void
  (event: 'select-detail', result: ReportResult): void
}>()

const formatTime = (iso: string) => new Date(iso).toLocaleString()

const getSummary = (result: ReportResult) => {
  const count = (result.resultCount !== undefined)
    ? result.resultCount
    : (Array.isArray(result.data) ? result.data.length : (result.data?.nodes?.length || 0))
  return `检测到 ${count} 条记录`
}
</script>
