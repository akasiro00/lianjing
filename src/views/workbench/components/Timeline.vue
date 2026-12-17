<template>
  <div class="timeline-container">
    <TimelineFilterBar
      v-model:search-query="searchQuery"
      v-model:date-range="dateRange"
      v-model:selected-types="selectedTypes"
      v-model:view-mode="viewMode"
    />

    <div class="timeline-content">
      <TimelineList
        v-if="viewMode === 'list'"
        :events="filteredEvents"
      />
      <div v-else ref="chartRef" class="timeline-chart-view"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import TimelineFilterBar from '../timeline/TimelineFilterBar.vue'
import TimelineList from '../timeline/TimelineList.vue'
import { useTimelineChart } from '../timeline/useTimelineChart'
import { useTimelineFilters } from '../timeline/useTimelineFilters'
import type { TimelineEvent } from '../timeline/timelinePresentation'

const props = withDefaults(defineProps<{
  events?: TimelineEvent[]
}>(), {
  events: () => []
})

const viewMode = ref('list')
const eventsRef = computed(() => props.events || [])

const {
  searchQuery,
  dateRange,
  selectedTypes,
  filteredEvents
} = useTimelineFilters(eventsRef)

const { chartRef } = useTimelineChart(viewMode, filteredEvents)
</script>
