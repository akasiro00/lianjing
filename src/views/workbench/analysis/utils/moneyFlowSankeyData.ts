export type MoneyFlowSankeyChartType = 'sankey' | 'graph'

export interface MoneyFlowSankeyRawData {
  nodes: any[]
  links: any[]
}

interface NodeStats {
  inDegree: number
  outDegree: number
  totalValue: number
}

const normalize = (value: any) => String(value).trim()

const getNodeCategory = (stats: NodeStats, degree: number) => {
  if (stats.totalValue > 1000000 || degree >= 10) return 0
  if (stats.totalValue > 100000 || degree >= 5) return 1
  return 2
}

const getNodeStyle = (rawNode: any) => {
  let itemStyle = rawNode?.itemStyle || {}

  if (rawNode?.riskLevel === 'high' || rawNode?.isSuspicious) {
    itemStyle = {
      ...itemStyle,
      color: '#f56c6c',
      borderColor: '#b91c1c',
      borderWidth: 2
    }
  } else if (rawNode?.riskLevel === 'medium') {
    itemStyle = {
      ...itemStyle,
      color: '#e6a23c'
    }
  }

  return itemStyle
}

const buildNodeStats = (rawData: MoneyFlowSankeyRawData) => {
  const nodeStats = new Map<string, NodeStats>()

  rawData.nodes.forEach((node) => {
    const id = normalize(node.id || node.name)
    if (!nodeStats.has(id)) {
      nodeStats.set(id, { inDegree: 0, outDegree: 0, totalValue: 0 })
    }
  })

  rawData.links.forEach((link) => {
    const source = normalize(link.source)
    const target = normalize(link.target)
    if (!nodeStats.has(source)) nodeStats.set(source, { inDegree: 0, outDegree: 0, totalValue: 0 })
    if (!nodeStats.has(target)) nodeStats.set(target, { inDegree: 0, outDegree: 0, totalValue: 0 })

    const sourceStats = nodeStats.get(source)!
    const targetStats = nodeStats.get(target)!
    const value = Number(link.value) || 0

    sourceStats.outDegree++
    sourceStats.totalValue += value
    targetStats.inDegree++
    targetStats.totalValue += value
  })

  return nodeStats
}

const buildChartNodes = (rawData: MoneyFlowSankeyRawData, nodeStats: Map<string, NodeStats>) => {
  const processedNodeIds = new Set<string>()
  const nodes: any[] = []
  const allNodeIds = new Set([
    ...rawData.nodes.map((node) => normalize(node.id || node.name)),
    ...rawData.links.map((link) => normalize(link.source)),
    ...rawData.links.map((link) => normalize(link.target))
  ])

  allNodeIds.forEach((id) => {
    if (processedNodeIds.has(id)) return
    processedNodeIds.add(id)

    const rawNode = rawData.nodes.find((node) => normalize(node.id || node.name) === id)
    const stats = nodeStats.get(id) || { inDegree: 0, outDegree: 0, totalValue: 0 }
    const degree = stats.inDegree + stats.outDegree
    const displayName = rawNode ? (rawNode.name || rawNode.id || rawNode.displayName) : id

    nodes.push({
      name: id,
      id,
      value: stats.totalValue,
      totalValue: stats.totalValue,
      degree,
      displayName,
      category: getNodeCategory(stats, degree),
      isSuspicious: rawNode?.isSuspicious,
      riskLevel: rawNode?.riskLevel,
      bcScore: rawNode?.bcScore,
      itemStyle: getNodeStyle(rawNode)
    })
  })

  return nodes
}

const splitSankeyBackEdges = (nodes: any[], links: any[]) => {
  const visited = new Set<string>()
  const stack = new Set<string>()
  const backEdges: any[] = []
  const adjacency = new Map<string, string[]>()

  links.forEach((link) => {
    if (!adjacency.has(link.source)) adjacency.set(link.source, [])
    adjacency.get(link.source)!.push(link.target)
  })

  const traverse = (nodeId: string) => {
    visited.add(nodeId)
    stack.add(nodeId)
    const neighbors = adjacency.get(nodeId) || []

    for (const neighbor of neighbors) {
      if (stack.has(neighbor)) {
        const link = links.find((item) => item.source === nodeId && item.target === neighbor)
        if (link) backEdges.push(link)
      } else if (!visited.has(neighbor)) {
        traverse(neighbor)
      }
    }

    stack.delete(nodeId)
  }

  nodes.forEach((node) => {
    if (!visited.has(node.name)) traverse(node.name)
  })

  backEdges.forEach((link) => {
    const originalTarget = link.target
    const newTargetName = `${originalTarget} (回流)`

    if (!nodes.find((node) => node.name === newTargetName)) {
      const originalNode = nodes.find((node) => node.name === originalTarget)
      nodes.push({
        name: newTargetName,
        value: link.value,
        displayName: originalNode ? `${originalNode.displayName} (回流)` : newTargetName,
        itemStyle: { color: '#f56c6c' },
        category: 2
      })
    }

    link.target = newTargetName
  })
}

export const processMoneyFlowSankeyData = (
  rawData: MoneyFlowSankeyRawData,
  type: MoneyFlowSankeyChartType
) => {
  const nodeStats = buildNodeStats(rawData)
  const categories = [
    { name: '核心节点' },
    { name: '重要节点' },
    { name: '普通节点' }
  ]
  const nodes = buildChartNodes(rawData, nodeStats)
  const links = rawData.links.map((link) => ({
    source: normalize(link.source),
    target: normalize(link.target),
    value: link.value,
    name: `${link.source} > ${link.target}`
  }))

  if (type === 'sankey') {
    splitSankeyBackEdges(nodes, links)
  }

  return { nodes, links, categories }
}
