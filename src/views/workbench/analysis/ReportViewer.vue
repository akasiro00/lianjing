<template>
  <div class="report-mode">
    <div v-if="analyzing" class="report-loading-state">
      <div class="report-spinner"></div>
      <h3>正在分析中...</h3>
      <p>已完成 {{ completedCount }} / {{ totalCount }}</p>
      <div class="report-progress-bar">
        <div class="report-progress-fill" :style="{ width: progressPercentage + '%' }"></div>
      </div>
    </div>

    <div v-else-if="!currentReport" class="report-empty-state">
      <div class="report-empty-icon">📄</div>
      <h3>暂无分析报告</h3>
      <p>请点击右上角“新建分析”开始</p>
    </div>

    <div v-else class="report-content">
      <ReportOverview
        v-if="activeView === 'overview'"
        :report="currentReport"
        :stats="stats"
        :exporting="exporting"
        @export="exportReport"
        @select-detail="$emit('select-detail', $event)"
      />

      <ReportDetailView
        v-else
        :active-view="activeView"
        :current-detail-result="currentDetailResult"
        :history-list="historyList"
        :can-show-chart="canShowChart"
        :show-chart="showChart"
        :is-generic-graph="isGenericGraph"
        :generic-graph-data="genericGraphData"
        :funds-graph-data="fundsGraphData"
        :active-case-id="activeCaseId"
        :render-fast-pass="renderFastPass"
        :can-render-as-table="canRenderAsTable"
        :chart-options="chartOptions"
        :chart-only="chartOnly"
        :table-data="tableData"
        @toggle-chart="toggleChartView"
        @rerun="$emit('rerun', $event)"
        @delete="$emit('delete', $event)"
        @view-original="handleViewOriginal"
        @view-relationship="handleViewRelationship"
        @view-details="handleViewDetails"
      />
    </div>

    <el-dialog v-model="showDetailModal" title="原始数据详情" width="600px" center>
      <div v-if="detailedRowData" class="report-json-viewer">
        <el-descriptions border :column="1" size="small">
          <el-descriptions-item
            v-for="(val, key) in detailedRowData"
            :key="key"
            :label="formatFieldLabel(key)"
          >
            {{ val }}
          </el-descriptions-item>
        </el-descriptions>
      </div>
    </el-dialog>

    <ReportFastPassDialog
      v-model="showFastPassModal"
      :details="fastPassDetails"
      :export-options="fastPassExportOptions"
      :active-case-id="activeCaseId"
    />

    <RelationshipDetailModal
      v-model="relationshipModalVisible"
      :identity="currentRelationshipIdentity"
      :case-id="activeCaseId"
    />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'

import { FastPassAnalyzer } from '@/services/analysis/analyzers/financial/FastPassAnalyzer'
import { useReportExport } from '@/composables/report/useReportExport'
import { useReportChart } from '@/composables/report/useReportChart'
import { useReportDetailActions } from '@/composables/report/useReportDetailActions'
import { useReportGraph } from '@/composables/report/useReportGraph'
import { useReportResultState } from '@/composables/report/useReportResultState'
import RelationshipDetailModal from './RelationshipDetailModal.vue'
import ReportDetailView from './components/ReportDetailView.vue'
import ReportFastPassDialog from './components/ReportFastPassDialog.vue'
import ReportOverview from './components/ReportOverview.vue'

const route = useRoute()
const activeCaseId = computed(() => route.query.caseId)

const props = defineProps({
  analyzing: { type: Boolean, default: false },
  currentReport: { type: Object, default: null },
  activeView: { type: String, default: 'overview' },
  completedCount: { type: Number, default: 0 },
  totalCount: { type: Number, default: 0 },
  historyList: { type: Array, default: () => [] }
})

defineEmits(['select-detail', 'rerun', 'delete', 'load-history'])

const {
  progressPercentage,
  currentDetailResult,
  tableData,
  canRenderAsTable,
  stats,
} = useReportResultState(props)

const { isGenericGraph, genericGraphData, fundsGraphData } = useReportGraph(currentDetailResult)

const fastPassRenderer = new FastPassAnalyzer('dummy')
const renderFastPass = (data) => fastPassRenderer.renderResult(data)

const {
  showDetailModal,
  detailedRowData,
  relationshipModalVisible,
  currentRelationshipIdentity,
  showFastPassModal,
  fastPassDetails,
  fastPassExportOptions,
  handleViewOriginal,
  handleViewRelationship,
  handleViewDetails,
} = useReportDetailActions({ caseId: activeCaseId })

const { exporting, formatFieldLabel, exportReport } = useReportExport(props, stats)
const { showChart, chartOnly, canShowChart, toggleChartView, chartOptions } = useReportChart(currentDetailResult)
</script>
