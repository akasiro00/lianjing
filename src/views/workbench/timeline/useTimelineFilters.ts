import { computed, ref, type Ref } from 'vue'
import {
  normalizeTimelineEventType,
  TIMELINE_EVENT_TYPES,
  type TimelineEvent,
  type TimelineEventGroup
} from './timelinePresentation'

type DateRange = [string, string] | null

export function useTimelineFilters(events: Ref<TimelineEvent[]>) {
  const searchQuery = ref('')
  const dateRange = ref<DateRange>(null)
  const selectedTypes = ref<TimelineEventGroup[]>([...TIMELINE_EVENT_TYPES])

  const filteredEvents = computed(() => {
    return events.value.filter((event) => {
      const type = normalizeTimelineEventType(event.event_type)
      if (!selectedTypes.value.includes(type)) return false

      if (dateRange.value && dateRange.value.length === 2) {
        const time = new Date(event.event_time || '').getTime()
        const start = new Date(dateRange.value[0]).getTime()
        const end = new Date(dateRange.value[1]).getTime() + 86400000
        if (!Number.isFinite(time) || time < start || time >= end) return false
      }

      const query = searchQuery.value.trim().toLowerCase()
      if (query) {
        const summary = (event.event_summary || '').toLowerCase()
        const location = (event.location || '').toLowerCase()
        if (!summary.includes(query) && !location.includes(query)) return false
      }

      return true
    })
  })

  return {
    searchQuery,
    dateRange,
    selectedTypes,
    filteredEvents
  }
}
