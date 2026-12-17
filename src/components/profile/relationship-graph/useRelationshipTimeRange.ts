import { ref } from 'vue'
import dayjs from 'dayjs'
import type { RelationshipEdge, RelationshipGraphData } from './types'

const ONE_DAY_MS = 86_400_000

interface UseRelationshipTimeRangeOptions {
  getData: () => RelationshipGraphData | undefined
  requestUpdate: () => void
}

const toTimestamp = (value: RelationshipEdge['created_at']) => {
  if (!value) return null

  const timestamp = new Date(value).getTime()
  return Number.isNaN(timestamp) ? null : timestamp
}

export function useRelationshipTimeRange(options: UseRelationshipTimeRangeOptions) {
  const minTime = ref(0)
  const maxTime = ref(100)
  const timeRange = ref<[number, number]>([0, 100])
  const hasTimeData = ref(false)

  const formatDate = (value: number) => {
    if (!value) return ''
    return dayjs(value).format('YYYY-MM-DD')
  }

  const initTimeRange = () => {
    const edges = options.getData()?.edges || []
    const times = edges
      .map(edge => toTimestamp(edge.created_at))
      .filter((time): time is number => time !== null)

    if (times.length === 0) {
      hasTimeData.value = false
      return
    }

    const min = Math.min(...times)
    const max = Math.max(...times)

    if (min === max) {
      minTime.value = min - ONE_DAY_MS
      maxTime.value = max + ONE_DAY_MS
    } else {
      minTime.value = min
      maxTime.value = max
    }

    timeRange.value = [minTime.value, maxTime.value]
    hasTimeData.value = true
  }

  const getFilteredEdges = () => {
    const edges = options.getData?.()?.edges || []

    if (!hasTimeData.value) {
      return edges
    }

    const [startTime, endTime] = timeRange.value
    return edges.filter(edge => {
      const timestamp = toTimestamp(edge.created_at) || 0
      return timestamp >= startTime && timestamp <= endTime
    })
  }

  const handleTimeChange = () => {
    options.requestUpdate()
  }

  return {
    minTime,
    maxTime,
    timeRange,
    hasTimeData,
    formatDate,
    initTimeRange,
    getFilteredEdges,
    handleTimeChange,
  }
}
