<template>
  <div class="money-flow-container">
    <MoneyFlowToolbar
      v-model:target-account="targetAccount"
      v-model:direction="direction"
      v-model:depth="depth"
      v-model:filter-amount-op="filterAmountOp"
      v-model:filter-amount-val="filterAmountVal"
      v-model:filter-opp-mode="filterOppMode"
      v-model:filter-opp-keywords="filterOppKeywords"
      :loading="loading"
      :exporting="exporting"
      :cycle-loading="cycleLoading"
      :interest-chain-loading="interestChainLoading"
      :investigative-loading="investigativeLoading"
      :has-data="hasData"
      @run="runAnalysis"
      @show-summary="showSummary = true"
      @export-report="exportReport"
      @detect-cycles="detectCycles"
      @interest-chain-analysis="runInterestChainAnalysis"
      @investigative-report="handleIntelligenceReport"
      @reset-filters="resetFilters"
    />

    <div class="money-flow-content">
      <div v-if="!hasData && !loading" class="money-flow-empty-state">
        <div class="icon">💰</div>
        <div>请输入起始账号开始分析资金流向</div>
      </div>

      <div v-if="hasData" class="money-flow-analysis-layout">
        <MoneyFlowChartPanel
          ref="sankeyRef"
          v-model:chart-height="chartHeight"
          :data="chartData"
          :timeline-data="timelineData"
          :selected-account="selectedAccount"
          :selected-display-name="selectedDisplayName"
          :timeline-loading="timelineLoading"
          @node-click="handleNodeClick"
          @link-contextmenu="handleLinkContext"
          @link-click="handleLinkClick"
        />
      </div>
    </div>

    <MoneyFlowSummaryDrawer
      v-model:visible="showSummary"
      v-model:rank-tab="rankTab"
      :target-account="targetAccount"
      :direction="direction"
      :filter-amount-op="filterAmountOp"
      :filter-amount-val="filterAmountVal"
      :node-count="nodeCount"
      :link-count="linkCount"
      :top-flows-by-amount="topFlowsByAmount"
      :top-flows-by-count="topFlowsByCount"
      :has-cycles="hasCycles"
      :detected-cycles="detectedCycles"
      :get-display-name="getDisplayName"
      @show-all-flows="allFlowsVisible = true"
      @flow-click="handleFlowClick"
    />

    <MoneyFlowFlowsDialog
      v-model:visible="allFlowsVisible"
      :flows="allFlows"
      @flow-click="handleFlowClick"
    />

    <MoneyFlowDetailsDialog
      v-model:visible="detailsVisible"
      :columns="detailColumns"
      :data="detailsData"
      :loading="detailsLoading"
      :case-id="detailDialogCaseId"
      @sort-change="handleDetailsSort"
    />

    <MoneyFlowReportDialog
      v-model:visible="reportVisible"
      :html="formattedReport"
      @export-pdf="exportPdfReport"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, ref } from 'vue'

import { useMoneyFlowAnalysis } from '@/composables/useMoneyFlowAnalysis'
import { useMoneyFlowDetails } from '@/composables/useMoneyFlowDetails'
import { useMoneyFlowExport } from '@/composables/useMoneyFlowExport'
import { useMoneyFlowFilters } from '@/composables/useMoneyFlowFilters'
import { useMoneyFlowInvestigativeReport } from '@/composables/useMoneyFlowInvestigativeReport'
import { useMoneyFlowTimeline } from '@/composables/useMoneyFlowTimeline'
import type { MoneyFlowNode } from '@/types/moneyFlow'
import MoneyFlowChartPanel from './money-flow/components/MoneyFlowChartPanel.vue'
import MoneyFlowDetailsDialog from './money-flow/components/MoneyFlowDetailsDialog.vue'
import MoneyFlowFlowsDialog from './money-flow/components/MoneyFlowFlowsDialog.vue'
import MoneyFlowReportDialog from './money-flow/components/MoneyFlowReportDialog.vue'
import MoneyFlowSummaryDrawer from './money-flow/components/MoneyFlowSummaryDrawer.vue'
import MoneyFlowToolbar from './money-flow/components/MoneyFlowToolbar.vue'
import { createMoneyFlowDetailColumns } from './money-flow/detailColumns'

const currentCaseId = inject('currentCaseId', ref(0)) as { value: number }
const sankeyRef = ref()
const chartHeight = ref<number | undefined>(800)
const detailColumns = createMoneyFlowDetailColumns()
const detailDialogCaseId = computed(() => Number(currentCaseId.value || 0))

const {
  filterAmountOp,
  filterAmountVal,
  filterOppMode,
  filterOppKeywords,
  resetFilters,
  buildFilters,
} = useMoneyFlowFilters()

const {
  targetAccount,
  direction,
  depth,
  loading,
  cycleLoading,
  interestChainLoading,
  investigativeLoading,
  hasData,
  showSummary,
  chartData,
  detectedCycles,
  rankTab,
  topFlowsByAmount,
  topFlowsByCount,
  hasCycles,
  getDisplayName,
  runAnalysis: originalRunAnalysis,
  detectCycles,
  runInterestChainAnalysis,
  runInvestigativeReport,
} = useMoneyFlowAnalysis(currentCaseId, buildFilters)

const {
  timelineData,
  timelineLoading,
  selectedAccount,
  selectedDisplayName,
  fetchTimeline,
  clearTimeline,
} = useMoneyFlowTimeline()

const {
  detailsVisible,
  detailsLoading,
  detailsData,
  allFlowsVisible,
  allFlows,
  handleLinkContext,
  handleLinkClick,
  handleFlowClick,
  handleNodeClick: openNodeDetails,
  handleDetailsSort,
} = useMoneyFlowDetails(currentCaseId, chartData, getDisplayName, buildFilters, sankeyRef)

const { exporting, exportReport } = useMoneyFlowExport(
  chartData,
  targetAccount,
  direction,
  depth,
  filterAmountOp,
  filterAmountVal,
  getDisplayName,
  sankeyRef,
)

const {
  reportVisible,
  formattedReport,
  handleIntelligenceReport,
  exportPdfReport,
} = useMoneyFlowInvestigativeReport(targetAccount, runInvestigativeReport)

const nodeCount = computed(() => chartData.value?.nodes.length ?? 0)
const linkCount = computed(() => chartData.value?.links.length ?? 0)

const runAnalysis = async () => {
  await originalRunAnalysis()
  if (hasData.value && targetAccount.value) {
    fetchTimeline(currentCaseId.value, targetAccount.value, getDisplayName(targetAccount.value))
  } else {
    clearTimeline()
  }
}

const handleNodeClick = (node: MoneyFlowNode) => {
  openNodeDetails(node)

  const account = node.name || node.id
  if (account && !account.includes(' (回流)') && !account.startsWith('Others_')) {
    fetchTimeline(currentCaseId.value, account, node.displayName)
  }
}
</script>
