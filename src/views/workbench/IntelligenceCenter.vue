<template>
  <div class="intelligence-center">
    <WorkbenchSidebar
      v-model="activeModel"
      :items="sidebarItems"
      class="intelligence-sidebar"
    >
      <template #methods>
        <IntelligenceToolList
          @open-pivot-table="openPivotTable"
          @open-money-flow="openMoneyFlow"
          @open-trace-analysis="openTraceAnalysis"
        />
      </template>

      <template #objects>
        <IntelligenceEntityList
          v-model:search-query="searchQuery"
          :entities="filteredEntities"
          :loading="loading"
          :progress="progress"
          :selected-entity="selectedEntity"
          :selection-mode="isSelectionMode"
          :selected-entity-ids="selectedEntityIds"
          :format-progress="formatProgress"
          @build-profile="buildProfile"
          @toggle-selection-mode="toggleSelectionMode"
          @toggle-entity-selection="toggleEntitySelection"
          @request-merge="mergeDialogVisible = true"
          @focus-entity="focusEntity"
        />
      </template>
    </WorkbenchSidebar>

    <div class="main-content">
      <div class="graph-area">
        <RelationshipGraph :data="graphData" :case-id="caseId" @node-click="handleSelect" />

        <IntelligenceReportPanel
          v-model:visible="reportVisible"
          :content="reportContent"
          :has-nodes="Boolean(graphData?.nodes?.length)"
          @generate="generateReport"
          @copy="copyReport"
        />
      </div>
    </div>

    <IntelligenceProfileDrawer
      v-model:visible="drawerVisible"
      :entity="selectedEntity"
      :timeline-data="timelineData"
    />

    <ProfileMergeDialog
      v-model:visible="mergeDialogVisible"
      :selected-profiles="selectedEntitiesForMerge"
      :loading="merging"
      @confirm="confirmMerge"
    />
  </div>
</template>

<script setup>
/**
 * @file IntelligenceCenter.vue
 * @description 情报中心工作台容器，负责组合侧栏、关系图、报告浮层与画像抽屉。
 */

import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import RelationshipGraph from '@/components/profile/RelationshipGraph.vue'
import WorkbenchSidebar from '@/components/workbench/WorkbenchSidebar.vue'
import { useIntelligenceEntities } from '@/composables/useIntelligenceEntities'
import { useIntelligenceReport } from '@/composables/useIntelligenceReport'
import ProfileMergeDialog from './profile/components/ProfileMergeDialog.vue'
import IntelligenceEntityList from './intelligence/components/IntelligenceEntityList.vue'
import IntelligenceProfileDrawer from './intelligence/components/IntelligenceProfileDrawer.vue'
import IntelligenceReportPanel from './intelligence/components/IntelligenceReportPanel.vue'
import IntelligenceToolList from './intelligence/components/IntelligenceToolList.vue'

const route = useRoute()
const emit = defineEmits(['open-tab'])
const activeModel = ref('objects')
const caseId = computed(() => route.params.caseId || route.query.caseId || 1)

const {
  searchQuery,
  loading,
  graphData,
  selectedEntity,
  timelineData,
  drawerVisible,
  progress,
  filteredEntities,
  isSelectionMode,
  selectedEntityIds,
  mergeDialogVisible,
  merging,
  selectedEntitiesForMerge,
  loadData,
  buildProfile,
  handleSelect,
  focusEntity,
  formatProgress,
  toggleSelectionMode,
  toggleEntitySelection,
  confirmMerge,
  openMoneyFlow,
  openTraceAnalysis,
  openPivotTable
} = useIntelligenceEntities(caseId, emit)

const { reportVisible, reportContent, generateReport, copyReport } = useIntelligenceReport(graphData)

const sidebarItems = computed(() => [
  { name: 'methods', title: '分析方法' },
  { name: 'objects', title: '对象列表', count: filteredEntities.value.length }
])

onMounted(() => loadData())
</script>
