<template>
  <div class="plugin-result-host">
    <PluginResultToolbar
      v-model:plugin-params="pluginParams"
      :plugin="plugin"
      :meta="meta"
      :view-label="viewLabel"
      :header-stats="headerStats"
      :param-defs="paramDefs"
      :loading="loading"
      @run="runAnalysis"
      @cancel="cancelAnalysis"
    />

    <div v-if="hasResultSubjectSwitch" class="result-subject-switch">
      <span>分析对象</span>
      <el-select
        :model-value="resultSubjectKey"
        size="small"
        :disabled="loading"
        @change="selectResultSubject"
      >
        <el-option
          v-for="subject in resultSubjectOptions"
          :key="subject.key"
          :label="subject.cardCount ? `${subject.label}（${subject.cardCount}张卡）` : subject.label"
          :value="subject.key"
        />
      </el-select>
    </div>

    <AnalysisPluginV1ResultFrame
      v-if="isV1Plugin && v1ExecutionId && v1Result && v1Artifact"
      class="plugin-result-body"
      :artifact="v1Artifact"
      :execution-id="v1ExecutionId"
      :result="v1Result"
      :allowed-actions="v1ResultActions"
      @open-transaction-rows="openV1TransactionRows"
    />

    <component
      v-else
      :is="resultComponent"
      class="plugin-result-body"
      :plugin="plugin"
      :rows="rows"
      :columns="columns"
      :meta="meta"
      :loading="loading"
      @open-detail="openDetail"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import PluginResultToolbar from './components/PluginResultToolbar.vue'
import AnalysisPluginV1ResultFrame from './v1/AnalysisPluginV1ResultFrame.vue'
import { usePluginResultHost } from './composables/usePluginResultHost'

const props = withDefaults(defineProps<{
  plugin?: any
  caseId?: string | number
  selectedCardNumbers?: any[]
  selectedSubjectIds?: any[]
  selectedSubjects?: any[]
}>(), {
  plugin: null,
  caseId: '',
  selectedCardNumbers: () => [],
  selectedSubjectIds: () => [],
  selectedSubjects: () => [],
})

const emit = defineEmits<{
  'open-detail': [payload: { plugin: any; row: any }]
}>()

const {
  loading,
  rows,
  columns,
  meta,
  pluginParams,
  paramDefs,
  resultComponent,
  viewLabel,
  headerStats,
  isV1Plugin,
  v1ExecutionId,
  v1Result,
  v1Artifact,
  resultSubjectKey,
  resultSubjectOptions,
  hasResultSubjectSwitch,
  selectResultSubject,
  runAnalysis,
  cancelAnalysis,
} = usePluginResultHost({
  plugin: computed(() => props.plugin),
  caseId: computed(() => props.caseId),
  selectedCardNumbers: computed(() => props.selectedCardNumbers),
  selectedSubjectIds: computed(() => props.selectedSubjectIds),
  selectedSubjects: computed(() => props.selectedSubjects),
})

const openDetail = (row: any) => {
  emit('open-detail', {
    plugin: props.plugin,
    row,
  })
}

const v1ResultActions = computed(() => {
  const actions = props.plugin?.capabilities?.resultActions
  return Array.isArray(actions) && actions.length > 0 ? actions : ['queryDataset']
})

const openV1TransactionRows = (payload: { rowIds: Array<string | number> }) => {
  emit('open-detail', {
    plugin: props.plugin,
    row: payload,
  })
}
</script>

<style scoped>
.plugin-result-host {
  display: flex;
  min-height: 0;
  height: 100%;
  flex-direction: column;
}

.plugin-result-body {
  min-height: 0;
  flex: 1;
}

.result-subject-switch {
  display: flex;
  min-height: 44px;
  align-items: center;
  gap: 10px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
}

.result-subject-switch > span {
  flex: none;
  color: var(--el-text-color-regular);
  font-size: 13px;
  font-weight: 600;
}

.result-subject-switch :deep(.el-select) {
  width: min(240px, calc(100% - 78px));
}
</style>
