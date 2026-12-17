<template>
  <div class="report-detail-view">
    <div class="report-detail-header">
      <div class="report-detail-title-row">
        <h2>{{ currentDetailResult?.pluginName }}</h2>
        <span v-if="historyList && historyList.length > 0" class="history-time-label">
          分析时间: {{ new Date(historyList[0].created_at).toLocaleString() }}
        </span>
      </div>
      <div class="report-detail-actions">
        <button v-if="canShowChart" class="report-action-btn secondary" @click="$emit('toggle-chart')">
          <span class="icon">{{ showChart ? '表' : '图' }}</span>
          <span>{{ showChart ? '切换表格' : '切换图表' }}</span>
        </button>
        <button class="report-action-btn primary" @click="$emit('rerun', activeView)">
          <span class="icon">↻</span>
          <span>重新分析</span>
        </button>
        <button class="report-action-btn danger" @click="$emit('delete', currentDetailResult)">
          <span class="icon">×</span>
          <span>删除</span>
        </button>
      </div>
    </div>

    <div class="case-detail-body">
      <div v-if="activeView === 'fast_pass'" v-html="renderFastPass(currentDetailResult?.data)"></div>
      <div v-else-if="activeView === 'funds-analysis' || isGenericGraph" class="funds-result">
        <div class="report-graph-panel">
          <RelationshipGraph
            :data="isGenericGraph ? genericGraphData : fundsGraphData"
            :case-id="activeCaseId"
          />
          <p class="report-graph-summary">
            共发现 {{ (isGenericGraph ? genericGraphData.nodes.length : fundsGraphData.nodes.length) }} 个节点，
            {{ (isGenericGraph ? genericGraphData.edges.length : fundsGraphData.edges.length) }} 条关联
          </p>
        </div>
      </div>

      <div v-else-if="canRenderAsTable" class="generic-table-result">
        <div v-if="showChart && chartOptions" class="chart-wrapper">
          <EChartsContainer :options="chartOptions" height="350px" />
        </div>
        <AnalysisResultTable
          v-if="!showChart || !chartOnly"
          :data="tableData"
          :analysis-type="currentDetailResult?.pluginId"
          :report-id="currentDetailResult?.reportId"
          :case-id="activeCaseId"
          :meta="currentDetailResult?.meta"
          @view-original="$emit('view-original', $event)"
          @view-relationship="$emit('view-relationship', $event)"
          @view-details="$emit('view-details', $event)"
        />
      </div>

      <div v-else class="generic-result">
        <pre v-if="currentDetailResult?.data">{{ JSON.stringify(currentDetailResult?.data, null, 2) }}</pre>
        <div v-else class="report-empty-data">无数据</div>
      </div>
    </div>
  </div>
</template>

<script setup>
import RelationshipGraph from '@/components/profile/RelationshipGraph.vue'
import AnalysisResultTable from '@/components/analysis/AnalysisResultTable.vue'
import EChartsContainer from '@/components/common/EChartsContainer.vue'

defineProps({
  activeView: { type: String, required: true },
  currentDetailResult: { type: Object, default: null },
  historyList: { type: Array, default: () => [] },
  canShowChart: { type: Boolean, default: false },
  showChart: { type: Boolean, default: false },
  isGenericGraph: { type: Boolean, default: false },
  genericGraphData: { type: Object, required: true },
  fundsGraphData: { type: Object, required: true },
  activeCaseId: { type: [String, Number], default: '' },
  renderFastPass: { type: Function, required: true },
  canRenderAsTable: { type: Boolean, default: false },
  chartOptions: { type: Object, default: null },
  chartOnly: { type: Boolean, default: false },
  tableData: { type: Array, default: null }
})

defineEmits([
  'toggle-chart',
  'rerun',
  'delete',
  'view-original',
  'view-relationship',
  'view-details'
])
</script>
