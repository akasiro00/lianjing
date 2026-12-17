<template>
  <div class="trace-analysis-container">
    <TraceAnalysisToolbar
      v-model:target-name="targetName"
      v-model:date-range="dateRange"
      :loading="loading"
      @run="runAnalysis"
      @load-demo="loadDemoData"
    />

    <div class="trace-analysis-content">
      <TraceAnalysisEmptyState v-if="!hasData && !loading" />
      <div v-if="hasData" class="trace-map-wrapper">
        <TraceMap :points="mapPoints" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { inject, ref, type Ref } from 'vue'
import TraceMap from './analysis/TraceMap.vue'
import TraceAnalysisEmptyState from './activity-trace/TraceAnalysisEmptyState.vue'
import TraceAnalysisToolbar from './activity-trace/TraceAnalysisToolbar.vue'
import { useActivityTraceAnalysis } from './activity-trace/useActivityTraceAnalysis'

const currentCaseId = inject<Ref<number | string | undefined>>('currentCaseId', ref())

const {
  targetName,
  dateRange,
  loading,
  hasData,
  mapPoints,
  runAnalysis,
  loadDemoData
} = useActivityTraceAnalysis(currentCaseId)
</script>
