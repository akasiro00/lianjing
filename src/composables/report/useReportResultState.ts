import { computed } from 'vue'

export function useReportResultState(props: any) {
  const progressPercentage = computed(() => (
    props.totalCount ? (props.completedCount / props.totalCount) * 100 : 0
  ))

  const currentDetailResult = computed(() => {
    if (!props.currentReport) return null

    return props.currentReport.results.find((result: any) => (
      result.type === props.activeView || result.pluginId === props.activeView
    ))
  })

  const tableData = computed(() => {
    const raw = currentDetailResult.value?.data
    if (!raw) return null

    if (Array.isArray(raw) && raw.length === 1 && typeof raw[0] === 'object') {
      const item = raw[0]
      if (item.highlights && Array.isArray(item.highlights)) return item.highlights
      if (item.nodes && Array.isArray(item.nodes)) return item.nodes
    }

    if (Array.isArray(raw)) return raw
    if (raw.nodes && Array.isArray(raw.nodes)) return raw.nodes
    return null
  })

  const canRenderAsTable = computed(() => tableData.value !== null)

  const stats = computed(() => {
    if (!props.currentReport) return { danger: 0, warning: 0, total: 0 }

    let total = 0
    let danger = 0
    let warning = 0

    props.currentReport.results.forEach((result: any) => {
      const count = result.resultCount !== undefined
        ? result.resultCount
        : (Array.isArray(result.data) ? result.data.length : (result.data?.nodes?.length || 0))

      total += count
      if (count > 0) warning += 1
    })

    return { total, warning, danger }
  })

  return {
    progressPercentage,
    currentDetailResult,
    tableData,
    canRenderAsTable,
    stats,
  }
}
