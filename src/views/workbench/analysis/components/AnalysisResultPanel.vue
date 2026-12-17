<template>
  <section class="result-panel">
    <BankCardSummaryPanel
      v-if="mode === 'bank'"
      :data="bank.data"
      :columns="bank.columns"
      :total="bank.total"
      :current-page="bank.currentPage"
      :page-size="bank.pageSize"
      :loading="bank.loading"
      :export-options="bank.exportOptions"
      :case-id="bank.caseId"
      :search-value="bank.searchValue"
      :empty-message="bank.emptyMessage"
      :show-empty-hint="bank.showEmptyHint"
      @search="bank.onSearch"
      @update:current-page="bank.onPageChange"
      @update:page-size="bank.onPageSizeChange"
      @sort-change="bank.onSortChange"
      @selection-change="bank.onSelectionChange"
      @open-selected="bank.onOpenSelected"
    />

    <div v-else class="analysis-result-view">
      <DedicatedAnalysisPanelHost
        v-if="active.dedicatedPanel"
        :active="active"
        :dedicated="dedicated"
      />

      <PluginResultHost
        v-else-if="active.genericPlugin"
        :plugin="plugin.plugin"
        :case-id="plugin.caseId"
        :selected-card-numbers="plugin.selectedBankCards"
        :selected-subject-ids="plugin.selectedSubjectIds"
        :selected-subjects="plugin.selectedSubjectNodes"
        @open-detail="plugin.onOpenDetail"
      />

      <AlgoConfigPanel
        v-else-if="active.analysisConfig"
        :all-plugins="config.allPlugins"
        :selected-algorithms="config.selectedAlgorithms.value"
        :analyzing="config.analyzing"
        :current-params="config.currentParams"
        @update:selected-algorithms="config.selectedAlgorithms.value = $event"
        @update-single-param="config.onUpdateParam"
        @open-tool="config.onOpenTool"
      />

      <div v-else class="analysis-result-empty">
        <el-empty
          description="请选择左侧分析方法查看结果"
          :image-size="110"
        >
          <el-button type="primary" plain size="small" @click="$emit('back-to-bank')">
            返回银行卡信息
          </el-button>
        </el-empty>
      </div>
    </div>
  </section>
</template>

<script setup>
import { defineAsyncComponent } from 'vue'

const AlgoConfigPanel = defineAsyncComponent(() => import('../AlgoConfigPanel.vue'))
const BankCardSummaryPanel = defineAsyncComponent(() => import('./BankCardSummaryPanel.vue'))
const DedicatedAnalysisPanelHost = defineAsyncComponent(() => import('./DedicatedAnalysisPanelHost.vue'))
const PluginResultHost = defineAsyncComponent(() => import('../plugin-results/PluginResultHost.vue'))

defineProps({
  mode: {
    type: String,
    required: true
  },
  active: {
    type: Object,
    required: true
  },
  bank: {
    type: Object,
    required: true
  },
  dedicated: {
    type: Object,
    required: true
  },
  plugin: {
    type: Object,
    required: true
  },
  config: {
    type: Object,
    required: true
  }
})

defineEmits(['back-to-bank'])
</script>
