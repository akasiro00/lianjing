import type { EChartsOption } from 'echarts'
import type {
  MoneyFlowNodePosition,
  MoneyFlowSankeyCategory,
  MoneyFlowSankeyChartType,
  MoneyFlowSankeyLink,
  MoneyFlowSankeyNode,
} from './types'

interface BuildMoneyFlowSankeyOptionOptions {
  chartType: MoneyFlowSankeyChartType
  nodes: MoneyFlowSankeyNode[]
  links: MoneyFlowSankeyLink[]
  categories: MoneyFlowSankeyCategory[]
  nodePositions: Map<string, MoneyFlowNodePosition>
}

const formatAmount = (value: unknown) => (Number(value) || 0).toLocaleString()

const buildTooltipFormatter = () => (params: any) => {
  if (params.dataType === 'edge') {
    return `${params.data.source} -> ${params.data.target} : ${formatAmount(params.data.value)}`
  }

  const node = params.data
  return `
    <div style="font-weight:bold">${node.displayName || params.name}</div>
    <div>ID: ${node.name}</div>
    <div>总金额: ¥${formatAmount(node.totalValue)}</div>
    <div>交易: ${node.degree || 0} 笔</div>
    ${node.bcScore ? `<div style="color:#e6a23c;font-weight:bold;margin-top:4px;">介数中心性: ${node.bcScore.toFixed(2)}</div>` : ''}
    ${node.isSuspicious ? '<div style="color:#f56c6c;font-weight:bold;">⚠️ 识别为疑似风险账户</div>' : ''}
  `
}

const buildSankeySeries = (nodes: MoneyFlowSankeyNode[], links: MoneyFlowSankeyLink[]) => ({
  type: 'sankey',
  data: nodes.map(node => ({ ...node })),
  links,
  emphasis: { focus: 'adjacency' },
  layoutIterations: 32,
  nodeWidth: 20,
  nodeGap: 16,
  lineStyle: {
    color: 'gradient',
    curveness: 0.5,
  },
  label: {
    position: 'right',
    color: '#000',
    formatter: (params: any) => {
      const name = params.data.displayName
      const id = params.name
      if (name && name !== id && !id.includes(name) && !id.startsWith('Others_')) {
        return `${name}\n${id}`
      }
      return name || id
    },
  },
})

const buildGraphNode = (
  node: MoneyFlowSankeyNode,
  nodePositions: Map<string, MoneyFlowNodePosition>,
) => {
  const position = nodePositions.get(node.name)
  const baseSize = 15
  const valueFactor = Math.log10((node.totalValue || 0) + 1) * 3
  const degreeFactor = (node.degree || 0) * 0.5
  const size = Math.min(80, Math.max(baseSize, valueFactor + degreeFactor))

  return {
    ...node,
    symbolSize: size,
    draggable: true,
    category: node.category,
    itemStyle: {
      ...node.itemStyle,
      ...(position?.fixed ? { borderColor: '#000', borderWidth: 2 } : {}),
    },
    fixed: position?.fixed || false,
    x: position?.x,
    y: position?.y,
    label: {
      show: size > 20,
      formatter: (params: any) => params.data.displayName || params.name,
    },
  }
}

const buildGraphSeries = (
  nodes: MoneyFlowSankeyNode[],
  links: MoneyFlowSankeyLink[],
  categories: MoneyFlowSankeyCategory[],
  nodePositions: Map<string, MoneyFlowNodePosition>,
) => ({
  type: 'graph',
  layout: 'force',
  categories,
  data: nodes.map(node => buildGraphNode(node, nodePositions)),
  links: links.map(link => ({
    ...link,
    lineStyle: {
      width: Math.min(8, 1 + Math.log10((link.value || 0) + 1) * 0.5),
    },
  })),
  roam: true,
  emphasis: {
    focus: 'adjacency',
    lineStyle: {
      width: 4,
    },
  },
  force: {
    repulsion: 800,
    edgeLength: [50, 300],
    gravity: 0.1,
    friction: 0.6,
  },
  lineStyle: {
    color: 'source',
    curveness: 0.2,
  },
  autoCurveness: true,
  edgeSymbol: ['none', 'arrow'],
  edgeSymbolSize: [4, 10],
})

export const buildMoneyFlowSankeyOption = ({
  chartType,
  nodes,
  links,
  categories,
  nodePositions,
}: BuildMoneyFlowSankeyOptionOptions): EChartsOption => {
  const option: EChartsOption = {
    tooltip: {
      trigger: 'item',
      triggerOn: 'mousemove',
      formatter: buildTooltipFormatter(),
    },
  }

  if (chartType === 'sankey') {
    option.series = [buildSankeySeries(nodes, links) as any]
    return option
  }

  option.legend = [{
    data: categories.map(category => category.name),
  }]
  option.series = [buildGraphSeries(nodes, links, categories, nodePositions) as any]
  return option
}

