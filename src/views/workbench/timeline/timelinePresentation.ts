export const TIMELINE_EVENT_TYPES = ['bank', 'call', 'travel', 'booking', 'other'] as const

export type TimelineEventGroup = typeof TIMELINE_EVENT_TYPES[number]

export interface TimelineEvent {
  event_time?: string
  event_type?: string
  event_summary?: string
  location?: string
  details?: string
}

export const TIMELINE_TYPE_LABELS: Record<TimelineEventGroup, string> = {
  bank: '资金交易',
  call: '通话记录',
  travel: '出行轨迹',
  booking: '订票记录',
  other: '其他'
}

export const TIMELINE_CHART_CATEGORIES = Object.values(TIMELINE_TYPE_LABELS)

export function normalizeTimelineEventType(type?: string): TimelineEventGroup {
  if (type === 'bank' || type === 'call') return type
  if (type === 'travel' || type === 'flight_departure' || type === 'train') return 'travel'
  if (type === 'flight_booking') return 'booking'
  return 'other'
}

export function getTimelineTagType(type?: string) {
  const group = normalizeTimelineEventType(type)
  if (group === 'bank') return 'primary'
  if (group === 'call') return 'success'
  if (group === 'travel') return 'warning'
  return 'info'
}

export function getTimelineColor(type?: string) {
  const group = normalizeTimelineEventType(type)
  if (group === 'bank') return '#409EFF'
  if (group === 'call') return '#67C23A'
  if (group === 'travel') return '#E6A23C'
  return '#909399'
}

export function getTimelineTypeName(type?: string) {
  const labels: Record<string, string> = {
    bank: '资金交易',
    call: '通话记录',
    travel: '出行记录',
    flight_departure: '民航离港',
    flight_booking: '民航订票',
    train: '铁路出行',
    other: '其他活动'
  }

  return labels[type || ''] || '其他活动'
}

export function getTimelineCategoryIndex(type?: string) {
  return TIMELINE_EVENT_TYPES.indexOf(normalizeTimelineEventType(type))
}

export function formatTimelineTime(time?: string) {
  if (!time) return ''
  const date = new Date(time)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('zh-CN', { hour12: false })
}

export function buildTimelineChartOption(events: TimelineEvent[]) {
  const data = events.map((event) => ({
    value: [
      new Date(event.event_time || '').getTime(),
      getTimelineCategoryIndex(event.event_type),
      event.event_summary || '',
      event.details || ''
    ],
    itemStyle: { color: getTimelineColor(event.event_type) }
  })).filter((item) => Number.isFinite(item.value[0] as number))

  return {
    title: { text: '活动轨迹时间轴' },
    tooltip: {
      trigger: 'item',
      formatter: (params: any) => {
        const date = new Date(params.value[0]).toLocaleString()
        const type = TIMELINE_CHART_CATEGORIES[params.value[1]]
        const summary = params.value[2]
        return `${date}<br/>${type}: ${summary}`
      }
    },
    grid: {
      top: 40,
      bottom: 30,
      left: 100,
      right: 40
    },
    xAxis: {
      type: 'time',
      splitLine: { show: true }
    },
    yAxis: {
      type: 'category',
      data: TIMELINE_CHART_CATEGORIES,
      splitLine: { show: true }
    },
    dataZoom: [
      { type: 'slider', xAxisIndex: 0, filterMode: 'empty' },
      { type: 'inside', xAxisIndex: 0, filterMode: 'empty' }
    ],
    series: [{
      type: 'scatter',
      symbolSize: 15,
      data
    }]
  }
}
