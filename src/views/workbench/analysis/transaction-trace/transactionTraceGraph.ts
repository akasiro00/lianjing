import type {
  WorkbenchGraphData,
  WorkbenchGraphEdge,
  WorkbenchGraphNode
} from '@/views/workbench/components/relationship-graph/types'

export const toTraceId = (value: unknown) => String(value || '').trim()

export const getRootTraceNodeId = (rootTransaction: any) => {
  return toTraceId(rootTransaction?.card_number || rootTransaction?.account_name)
}

export const buildRootTraceNode = (rootTransaction: any): WorkbenchGraphNode | null => {
  const nodeId = getRootTraceNodeId(rootTransaction)
  if (!nodeId) return null

  return {
    id: nodeId,
    name: nodeId,
    display_label: rootTransaction.account_name || rootTransaction.card_number,
    type: 'account',
    ...rootTransaction,
    symbolSize: 30,
    itemStyle: {
      color: '#f56c6c',
      borderColor: '#666',
      borderWidth: 2,
      shadowBlur: 10,
      shadowColor: 'rgba(0, 0, 0, 0.3)'
    },
    label: {
      show: true,
      formatter: (params: any) => `${params.data.display_label || params.name}\n(当前对象)`,
      fontWeight: 'bold'
    }
  }
}

export const normalizeTraceNode = (
  node: WorkbenchGraphNode,
  rootTransaction: any
): WorkbenchGraphNode => {
  const nodeId = toTraceId(node.id)
  const isRoot = nodeId === getRootTraceNodeId(rootTransaction)

  return {
    ...node,
    id: nodeId,
    name: nodeId,
    symbolSize: node.symbolSize || 30,
    itemStyle: node.itemStyle || { color: isRoot ? '#f56c6c' : '#409eff' }
  }
}

export const createTraceTransferEdge = (
  source: string,
  target: string,
  label: string
): WorkbenchGraphEdge | null => {
  const normalizedSource = toTraceId(source)
  const normalizedTarget = toTraceId(target)
  if (!normalizedSource || !normalizedTarget || normalizedSource === normalizedTarget) return null

  return {
    source: normalizedSource,
    target: normalizedTarget,
    relation_type: label,
    value: label,
    lineStyle: {
      width: 2,
      curveness: 0.2
    }
  }
}

export const mergeTraceNode = (
  graphData: WorkbenchGraphData,
  node: WorkbenchGraphNode,
  rootTransaction: any
) => {
  const normalizedNode = normalizeTraceNode(node, rootTransaction)
  const exists = graphData.nodes.some((item) => item.id === normalizedNode.id)
  if (!exists) graphData.nodes.push(normalizedNode)
}

export const mergeTraceEdge = (
  graphData: WorkbenchGraphData,
  edge: WorkbenchGraphEdge | null
) => {
  if (!edge) return false

  const exists = graphData.edges.some((item) => {
    return item.source === edge.source && item.target === edge.target
  })
  if (exists) return false

  graphData.edges.push(edge)
  return true
}

export const formatTraceAmount = (value: unknown) => {
  const numericValue = Number(value)
  if (!Number.isFinite(numericValue)) return '0.00'

  return numericValue.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })
}

export const cloneTracePayload = <T>(payload: T): T => {
  return JSON.parse(JSON.stringify(payload))
}
