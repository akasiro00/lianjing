import type { EChartsOption } from 'echarts'
import type {
  WorkbenchGraphData,
  WorkbenchGraphEdge,
  WorkbenchGraphHighlightData,
  WorkbenchGraphLayout,
  WorkbenchGraphNode,
} from './types'

interface BuildWorkbenchRelationshipGraphOptionOptions {
  data?: WorkbenchGraphData
  layout: WorkbenchGraphLayout
  pathStart: WorkbenchGraphNode | null
  pathEnd: WorkbenchGraphNode | null
  highlightData?: WorkbenchGraphHighlightData | null
}

const graphCategories = [
  { name: 'person', itemStyle: { color: '#409EFF' } },
  { name: 'company', itemStyle: { color: '#E6A23C' } },
  { name: 'account', itemStyle: { color: '#67C23A' } },
]

const graphForceConfig = {
  repulsion: 1000,
  edgeLength: [100, 300],
  friction: 0.6,
}

const getCategory = (type?: string) => {
  if (type === 'person') return 0
  if (type === 'company') return 1
  return 2
}

const buildHighlightState = (
  pathStart: WorkbenchGraphNode | null,
  pathEnd: WorkbenchGraphNode | null,
  highlightData?: WorkbenchGraphHighlightData | null,
) => {
  const highlightNodeIds = new Set<string>()
  const highlightEdgeKeys = new Set<string>()

  highlightData?.nodes.forEach((node) => highlightNodeIds.add(String(node.id)))
  highlightData?.edges.forEach((edge) => {
    highlightEdgeKeys.add(`${edge.source}-${edge.target}`)
    highlightEdgeKeys.add(`${edge.target}-${edge.source}`)
  })

  if (pathStart) highlightNodeIds.add(String(pathStart.id))
  if (pathEnd) highlightNodeIds.add(String(pathEnd.id))

  return { highlightNodeIds, highlightEdgeKeys }
}

const formatTooltip = (params: any) => {
  if (params.dataType === 'node') {
    const label = params.data.display_label || params.data.name
    let content = `<strong>${label}</strong>`
    if (params.data.card_number && params.data.card_number !== label) {
      content += `<br/>${params.data.card_number}`
    }
    return content
  }

  const edgeValue = params.data.displayValue || params.data.value
  const value = edgeValue ? `金额: ${edgeValue}` : ''
  return `<strong>${params.data.relation_type || '关联'}</strong><br/>${value}`
}

const buildGraphNodes = (
  data: WorkbenchGraphData | undefined,
  isHighlighting: boolean,
  pathStart: WorkbenchGraphNode | null,
  pathEnd: WorkbenchGraphNode | null,
  highlightNodeIds: Set<string>,
) => (data?.nodes || []).map((node) => {
  const nodeId = String(node.id)
  const itemStyle = { ...node.itemStyle }
  const label = { show: true }

  if (isHighlighting) {
    if (highlightNodeIds.has(nodeId)) {
      itemStyle.opacity = 1

      if (pathStart && nodeId === String(pathStart.id)) {
        itemStyle.borderColor = 'green'
      }
      if (pathEnd && nodeId === String(pathEnd.id)) {
        itemStyle.borderColor = 'red'
      }
      if (
        (pathStart && nodeId === String(pathStart.id))
        || (pathEnd && nodeId === String(pathEnd.id))
      ) {
        itemStyle.borderWidth = 4
      }
    } else {
      itemStyle.opacity = 0.1
      label.show = false
    }
  }

  return {
    ...node,
    id: nodeId,
    name: nodeId,
    display_label: node.display_label || node.name || node.id,
    category: getCategory(node.type),
    symbolSize: node.symbolSize || 30,
    itemStyle,
    label,
  }
})

const buildGraphLinks = (
  edges: WorkbenchGraphEdge[],
  isHighlighting: boolean,
  highlightEdgeKeys: Set<string>,
) => edges.map((edge) => {
  const lineStyle = { ...edge.lineStyle }

  if (isHighlighting) {
    const key = `${edge.source}-${edge.target}`
    const reverseKey = `${edge.target}-${edge.source}`

    if (highlightEdgeKeys.has(key) || highlightEdgeKeys.has(reverseKey)) {
      lineStyle.opacity = 1
      lineStyle.width = 4
      lineStyle.color = 'red'
    } else {
      lineStyle.opacity = 0.05
    }
  }

  return {
    ...edge,
    source: String(edge.source),
    target: String(edge.target),
    value: Number(edge.value) || undefined,
    displayValue: edge.value || '',
    lineStyle,
  }
})

export function buildWorkbenchRelationshipGraphOption({
  data,
  layout,
  pathStart,
  pathEnd,
  highlightData = null,
}: BuildWorkbenchRelationshipGraphOptionOptions): EChartsOption {
  const isHighlighting = Boolean(highlightData || pathStart)
  const { highlightNodeIds, highlightEdgeKeys } = buildHighlightState(pathStart, pathEnd, highlightData)

  return {
    title: {
      text: '关系网络图谱',
      top: 'bottom',
      left: 'right',
    },
    tooltip: {
      trigger: 'item',
      formatter: formatTooltip,
    },
    legend: [{
      data: ['person', 'company', 'account'],
    }],
    series: [
      {
        type: 'graph',
        layout,
        data: buildGraphNodes(data, isHighlighting, pathStart, pathEnd, highlightNodeIds),
        links: buildGraphLinks(data?.edges || [], isHighlighting, highlightEdgeKeys),
        categories: graphCategories,
        roam: true,
        label: {
          show: true,
          position: 'right',
          formatter: (params: any) => params.data.display_label || params.name,
        },
        lineStyle: {
          color: 'source',
          curveness: 0.3,
          width: 2,
        },
        edgeSymbol: ['none', 'arrow'],
        edgeSymbolSize: [4, 10],
        autoCurveness: true,
        force: layout === 'force' ? graphForceConfig : undefined,
      },
    ],
  }
}
