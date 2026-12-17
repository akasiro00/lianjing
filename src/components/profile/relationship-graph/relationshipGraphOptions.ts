import type { EChartsOption } from 'echarts'
import type {
  RelationshipEdge,
  RelationshipGraphData,
  RelationshipNode,
  RelationshipPathData,
} from './types'

interface BuildRelationshipGraphOptionOptions {
  data?: RelationshipGraphData
  edges: RelationshipEdge[]
  isPathMode: boolean
  pathStart: RelationshipNode | null
  pathEnd: RelationshipNode | null
  pathData: RelationshipPathData | null
}

const buildHighlightState = (
  pathStart: RelationshipNode | null,
  pathEnd: RelationshipNode | null,
  pathData: RelationshipPathData | null,
) => {
  const highlightNodeIds = new Set<string>()
  const highlightEdgeKeys = new Set<string>()

  if (pathStart) highlightNodeIds.add(String(pathStart.id))
  if (pathEnd) highlightNodeIds.add(String(pathEnd.id))

  pathData?.nodes.forEach(node => highlightNodeIds.add(String(node.id)))
  pathData?.edges.forEach(edge => {
    highlightEdgeKeys.add(`${edge.source}-${edge.target}`)
    highlightEdgeKeys.add(`${edge.target}-${edge.source}`)
  })

  return {
    highlightNodeIds,
    highlightEdgeKeys,
  }
}

export function buildRelationshipGraphOption(options: BuildRelationshipGraphOptionOptions): EChartsOption {
  const { data, edges, isPathMode, pathStart, pathEnd, pathData } = options
  const isHighlighting = isPathMode && Boolean(pathStart || pathData)
  const { highlightNodeIds, highlightEdgeKeys } = buildHighlightState(pathStart, pathEnd, pathData)

  const nodes = Array.isArray(data?.nodes)
    ? data.nodes.map(node => {
        let itemStyle = { ...node.itemStyle }
        const label = { show: true, position: 'right' as const, formatter: '{b}' }
        let opacity = 1

        if (isHighlighting) {
          if (highlightNodeIds.has(String(node.id))) {
            if (pathStart && String(node.id) === String(pathStart.id)) {
              itemStyle = { ...itemStyle, borderColor: '#67C23A', borderWidth: 4 }
            } else if (pathEnd && String(node.id) === String(pathEnd.id)) {
              itemStyle = { ...itemStyle, borderColor: '#F56C6C', borderWidth: 4 }
            } else {
              itemStyle = { ...itemStyle, borderColor: '#E6A23C', borderWidth: 2 }
            }
          } else {
            opacity = 0.1
            label.show = false
          }
        }

        return {
          ...node,
          id: String(node.id),
          name: node.name,
          symbolSize: node.type === 'company' ? 30 : 20,
          category: node.type === 'company' ? 1 : 0,
          value: node.risk_score,
          draggable: true,
          itemStyle: { ...itemStyle, opacity },
          label,
        }
      })
    : []

  const links = edges.map(edge => {
    let lineStyle = { ...edge.lineStyle }
    let opacity = 1

    if (isHighlighting) {
      const key = `${edge.source}-${edge.target}`
      if (highlightEdgeKeys.has(key)) {
        lineStyle = { ...lineStyle, width: 4, color: '#E6A23C' }
      } else {
        opacity = 0.05
      }
    }

    return {
      ...edge,
      source: String(edge.source),
      target: String(edge.target),
      value: edge.weight,
      lineStyle: { ...lineStyle, opacity },
    }
  })

  return {
    title: {
      text: '关系图谱',
      top: 'top',
      left: 'left',
    },
    tooltip: {},
    legend: [{
      data: ['person', 'company'],
      bottom: 0,
    }],
    series: [
      {
        name: '关系网络',
        type: 'graph',
        layout: 'force',
        data: nodes,
        links,
        categories: [
          { name: 'person' },
          { name: 'company' },
        ],
        roam: true,
        label: {
          show: true,
          position: 'right',
          formatter: '{b}',
        },
        force: {
          repulsion: 100,
        },
      },
    ],
  }
}
