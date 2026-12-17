<template>
  <div class="analysis-container">
    <div class="analysis-sidebar-shell" :class="{ collapsed: algorithmPanelCollapsed }">
      <AnalysisSidebar
        v-if="!algorithmPanelCollapsed"
        :active-view="activeView"
        :all-plugins="allPlugins"
        @update:activeView="handleActiveViewUpdate"
        @select-plugin="handlePluginSelect"
        @import="showImportModal = true"
        @refresh="refreshPlugins"
      />
      <button
        type="button"
        class="column-collapse-btn algorithm-collapse"
        :title="algorithmPanelCollapsed ? '展开分析方法栏' : '收起分析方法栏'"
        @click="algorithmPanelCollapsed = !algorithmPanelCollapsed"
      >
        <el-icon>
          <ArrowRight v-if="algorithmPanelCollapsed" />
          <ArrowLeft v-else />
        </el-icon>
      </button>
      <div v-if="algorithmPanelCollapsed" class="collapsed-column-label">分析方法</div>
    </div>

    <main class="analysis-main">
      <header class="analysis-header">
        <div class="header-left">
          <div class="title">智能分析中心</div>
          <div class="divider"></div>
          <div class="header-meta">
            <span>对象 {{ selectedSubjectIds.length }}</span>
            <span>银行卡 {{ selectedBankCards.length }}</span>
            <span>流水 {{ bankTotal }}</span>
          </div>
        </div>

        <div class="header-right">
          <el-segmented
            v-model="rightPanelMode"
            :options="rightPanelOptions"
            size="small"
          />
        </div>
      </header>

      <section class="analysis-workspace" :class="{ 'subject-collapsed': subjectPanelCollapsed }">
        <AnalysisSubjectPanel
          v-model:collapsed="subjectPanelCollapsed"
          v-model:keyword="subjectKeyword"
          :nodes="filteredSubjectNodes"
          :selected-card-count="selectedCardNumbers.length"
          :loading="entityStore.loading"
          :is-subject-selected="isSubjectSelected"
          :is-subject-expanded="isSubjectExpanded"
          :is-bank-card-selected="isBankCardSelected"
          :toggle-subject-expand="toggleSubjectExpand"
          :toggle-subject="toggleSubject"
          :toggle-bank-card-selection="toggleBankCardSelection"
          @refresh="handleRefreshSubjects"
          @select-all="selectAllVisibleSubjects"
          @clear-subjects="clearSelectedSubjects"
          @clear-bank-cards="clearSelectedBankCards"
        />

        <AnalysisResultPanel
          :mode="rightPanelMode"
          :active="resultPanelActive"
          :bank="bankPanel"
          :dedicated="dedicatedResultPanel"
          :plugin="pluginResultPanel"
          :config="configResultPanel"
          @back-to-bank="rightPanelMode = 'bank'"
        />
      </section>
    </main>

    <AnalysisProgressDialog
      v-model:visible="analyzing"
      :progress="progress"
      :format-time="formatTime"
      @cancel="cancelAnalysisJob"
    />

    <AlgorithmImportModal v-model:visible="showImportModal" @success="refreshPlugins" />
  </div>
</template>

<script setup>
import { defineAsyncComponent } from 'vue'
import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue'

import AlgorithmImportModal from './components/AlgorithmImportModal.vue'
import AnalysisSidebar from './analysis/AnalysisSidebar.vue'
import AnalysisProgressDialog from './analysis/components/AnalysisProgressDialog.vue'
import AnalysisResultPanel from './analysis/components/AnalysisResultPanel.vue'
import { useAnalysisWorkspaceController } from './analysis/composables/useAnalysisWorkspaceController'

const AnalysisSubjectPanel = defineAsyncComponent(() => import('./analysis/components/AnalysisSubjectPanel.vue'))
const emit = defineEmits(['open-tab'])

const {
  entityStore,
  selectedSubjectIds,
  selectedCardNumbers,
  selectedBankCards,
  bankTotal,
  algorithmPanelCollapsed,
  subjectPanelCollapsed,
  activeView,
  rightPanelMode,
  rightPanelOptions,
  showImportModal,
  allPlugins,
  analyzing,
  progress,
  refreshPlugins,
  formatTime,
  cancelAnalysisJob,
  subjectKeyword,
  filteredSubjectNodes,
  isSubjectSelected,
  isSubjectExpanded,
  isBankCardSelected,
  toggleSubjectExpand,
  toggleSubject,
  selectAllVisibleSubjects,
  clearSelectedSubjects,
  toggleBankCardSelection,
  clearSelectedBankCards,
  resultPanelActive,
  bankPanel,
  dedicatedResultPanel,
  pluginResultPanel,
  configResultPanel,
  handleActiveViewUpdate,
  handlePluginSelect,
  handleRefreshSubjects
} = useAnalysisWorkspaceController((tab) => emit('open-tab', tab))</script>
