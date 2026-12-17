import { computed, type Ref } from 'vue'

import type { MoneyFlowChartData } from '@/types/moneyFlow'

const isAggregateNode = (id: string) => id.startsWith('Others_')

export function useMoneyFlowRanking(chartData: Ref<MoneyFlowChartData | null>) {
  const getDisplayName = (id: string) => {
    if (!chartData.value?.nodes) return id
    const node = chartData.value.nodes.find(item => item.id === id)

    if (isAggregateNode(id)) {
      return node?.name || '其他'
    }

    return node && node.name ? `${id} (${node.name})` : id
  }

  const topFlowsByAmount = computed(() => {
    if (!chartData.value?.links) return []
    return [...chartData.value.links]
      .filter(link => !isAggregateNode(link.source) && !isAggregateNode(link.target))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10)
      .map(link => ({
        source: link.source,
        target: link.target,
        sourceName: getDisplayName(link.source),
        targetName: getDisplayName(link.target),
        value: link.value,
        count: link.count || 0,
      }))
  })

  const topFlowsByCount = computed(() => {
    if (!chartData.value?.links) return []
    return [...chartData.value.links]
      .filter(link => !isAggregateNode(link.source) && !isAggregateNode(link.target))
      .sort((a, b) => (b.count || 0) - (a.count || 0))
      .slice(0, 10)
      .map(link => ({
        source: link.source,
        target: link.target,
        sourceName: getDisplayName(link.source),
        targetName: getDisplayName(link.target),
        value: link.value,
        count: link.count || 0,
      }))
  })

  const hasCycles = computed(() => {
    if (!chartData.value?.nodes) return false
    return chartData.value.nodes.some(node => node.name.includes('(回流)'))
  })

  return {
    topFlowsByAmount,
    topFlowsByCount,
    hasCycles,
    getDisplayName
  }
}
