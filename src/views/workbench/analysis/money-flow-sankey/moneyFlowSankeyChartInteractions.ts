import type { ECharts, EChartsOption } from 'echarts'
import type { Ref } from 'vue'

import { downloadDataUrl } from '@/utils/download'
import type { MoneyFlowLinkEvent } from '@/types/moneyFlow'
import type {
  MoneyFlowNode,
  MoneyFlowNodePosition,
  MoneyFlowSankeyChartType,
  MoneyFlowSankeyLink,
  MoneyFlowSankeyNode,
} from './types'

export const sankeyImageOptions = {
  type: 'png' as const,
  pixelRatio: 2,
  backgroundColor: '#fff',
}

const toLinkEvent = (params: any): MoneyFlowLinkEvent => ({
  source: params.data.source,
  target: params.data.target,
  event: params.event.event,
})

export function fixDraggedSankeyNodePosition({
  chartInstance,
  chartType,
  currentNodes,
  nodePositions,
  params
}: {
  chartInstance: ECharts | null
  chartType: MoneyFlowSankeyChartType
  currentNodes: Ref<MoneyFlowSankeyNode[]>
  nodePositions: Ref<Map<string, MoneyFlowNodePosition>>
  params: any
}) {
  if (chartType !== 'graph' || params.dataType !== 'node' || !chartInstance) return

  const seriesData = (chartInstance as any).getModel().getSeriesByIndex(0).getData()
  const layout = seriesData.getItemLayout(params.dataIndex)
  if (!layout) return

  const name = params.data.name
  const position = { x: layout[0], y: layout[1], fixed: true }
  nodePositions.value.set(name, position)

  const node = currentNodes.value.find(item => item.name === name)
  if (!node) return

  node.x = position.x
  node.y = position.y
  node.fixed = true
  node.itemStyle = {
    ...node.itemStyle,
    borderColor: '#000',
    borderWidth: 2,
  }

  chartInstance.setOption({
    series: [{ data: currentNodes.value }],
  } as EChartsOption)
}

export function bindMoneyFlowSankeyChartEvents({
  chartInstance,
  onNodeClick,
  onLinkClick,
  onLinkContextMenu,
  onMouseUp
}: {
  chartInstance: ECharts | null
  onNodeClick: (node: MoneyFlowNode) => void
  onLinkClick: (params: MoneyFlowLinkEvent) => void
  onLinkContextMenu: (params: MoneyFlowLinkEvent) => void
  onMouseUp: (params: any) => void
}) {
  if (!chartInstance) return

  chartInstance.off('click')
  chartInstance.off('contextmenu')
  chartInstance.off('mouseup')

  chartInstance.on('click', (params: any) => {
    if (params.dataType === 'node') {
      onNodeClick(params.data)
      return
    }

    if (params.dataType === 'edge') {
      onLinkClick(toLinkEvent(params))
    }
  })

  chartInstance.on('contextmenu', (params: any) => {
    if (params.dataType !== 'edge') return

    params.event?.stop?.()
    onLinkContextMenu(toLinkEvent(params))
  })

  chartInstance.on('mouseup', onMouseUp)
}

export function highlightMoneyFlowSankeyLink(
  chartInstance: ECharts | null,
  currentLinks: MoneyFlowSankeyLink[],
  source: string,
  target: string
) {
  if (!chartInstance) return

  const link = currentLinks.find(item =>
    item.source === source && (item.target === target || item.target === `${target} (回流)`),
  )
  if (!link) return

  chartInstance.dispatchAction({ type: 'highlight', seriesIndex: 0, name: link.name })
  chartInstance.dispatchAction({ type: 'showTip', seriesIndex: 0, name: link.name })
}

export function downloadSankeyImage(chartInstance: ECharts | null) {
  const url = chartInstance?.getDataURL(sankeyImageOptions) ?? null
  if (!url) return

  downloadDataUrl(`资金流向分析_${Date.now()}.png`, url)
}
