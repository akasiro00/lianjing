import type { EdgeSummary, GraphData, GraphEdge, GraphNode } from './types'

const RELATION_LABELS: Record<string, string> = {
    link: '关联',
    transaction: '资金往来',
    bank_transfer: '银行转账',
    relative: '亲属',
    colleague: '同事',
    shareholder: '股东',
    legal_rep: '法人',
}

const buildNodeMap = (nodes: GraphNode[]) =>
    nodes.reduce<Record<string, GraphNode>>((map, node) => {
        map[String(node.id)] = node
        return map
    }, {})

const summarizeEdges = (edges: GraphEdge[]) => {
    const edgeSummary: Record<string, EdgeSummary> = {}

    edges.forEach((edge) => {
        const source = String(edge.source)
        const target = String(edge.target)
        const isSelf = source === target
        const [nodeA, nodeB] = isSelf || source < target
            ? [source, target]
            : [target, source]
        const key = isSelf ? source : `${nodeA}-${nodeB}`

        if (!edgeSummary[key]) {
            edgeSummary[key] = {
                count: 0,
                types: new Set(),
                nodeA,
                nodeB,
                isSelf,
            }
        }

        edgeSummary[key].count += 1
        if (edge.relation_type) edgeSummary[key].types.add(edge.relation_type)
    })

    return edgeSummary
}

const buildOverview = (
    nodes: GraphNode[],
    edges: GraphEdge[],
    edgeSummary: Record<string, EdgeSummary>,
) => {
    const personCount = nodes.filter((node) => node.category === 0 || node.type === 'person').length
    const companyCount = nodes.filter((node) => node.category === 1 || node.type === 'company').length
    const activeNodeIds = new Set<string>()

    Object.values(edgeSummary).forEach((summary) => {
        if (!summary.isSelf) {
            activeNodeIds.add(summary.nodeA)
            activeNodeIds.add(summary.nodeB)
        }
    })

    const relationGroupCount = Object.values(edgeSummary).filter((summary) => !summary.isSelf).length
    return `【概览】\n本次研判共涉及 ${nodes.length} 个实体（${personCount} 人 / ${companyCount} 企）。\n其中 ${activeNodeIds.size} 个实体存在交互关联，共发现 ${edges.length} 条交互记录（聚合为 ${relationGroupCount} 组关系）。`
}

const buildCoreNodeSection = (
    nodes: GraphNode[],
    nodeMap: Record<string, GraphNode>,
    edgeSummary: Record<string, EdgeSummary>,
) => {
    const nodeDegree: Record<string, number> = {}
    nodes.forEach((node) => { nodeDegree[String(node.id)] = 0 })

    Object.values(edgeSummary).forEach((summary) => {
        if (!summary.isSelf) {
            nodeDegree[summary.nodeA] += 1
            nodeDegree[summary.nodeB] += 1
        }
    })

    const sortedNodes = Object.entries(nodeDegree)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 3)
        .filter(([, degree]) => degree > 0)

    if (sortedNodes.length === 0) {
        return '\n【核心关注对象】\n当前网络较为离散，未发现明显的中心枢纽节点。'
    }

    const coreNames = sortedNodes.map(([id, degree]) => {
        const node = nodeMap[id]
        return `${node.name} (连接 ${degree} 个对象)`
    }).join('、')

    return `\n【核心关注对象】\n根据网络中心度（连接对象的数量），建议重点关注：${coreNames}。这些对象是网络中的枢纽节点。`
}

const buildRelationDetailSection = (
    sortedLinks: EdgeSummary[],
    nodeMap: Record<string, GraphNode>,
) => {
    if (sortedLinks.length === 0) {
        return ['\n【关联情况】\n未发现不同实体之间的直接关联。']
    }

    const parts = ['\n【主要关联详情】']

    sortedLinks.slice(0, 10).forEach((link) => {
        const nodeA = nodeMap[link.nodeA]
        const nodeB = nodeMap[link.nodeB]
        if (!nodeA || !nodeB) return

        const typeDesc = Array.from(link.types)
            .map((type) => RELATION_LABELS[type] || type)
            .join('/')

        parts.push(`- ${nodeA.name} ↔ ${nodeB.name} ：共 ${link.count} 次交互 (${typeDesc || '关联'})`)
    })

    if (sortedLinks.length > 10) {
        parts.push(`... (还有 ${sortedLinks.length - 10} 组关联关系未列出)`)
    }

    return parts
}

const buildSelfLinkSection = (
    selfLinks: EdgeSummary[],
    nodeMap: Record<string, GraphNode>,
) => {
    if (selfLinks.length === 0) return null

    const topSelf = selfLinks.sort((a, b) => b.count - a.count).slice(0, 3)
    const selfDesc = topSelf.map((link) => `${nodeMap[link.nodeA]?.name}(${link.count}次)`).join('、')
    return `\n【内部流转】\n发现部分实体存在频繁的内部资金流转或自关联：${selfDesc}。`
}

export const generateGraphReport = (data: GraphData): string => {
    if (!data?.nodes?.length) {
        return '暂无图谱数据，无法生成分析报告。'
    }

    const nodes = data.nodes || []
    const edges = data.edges || data.links || []
    const nodeMap = buildNodeMap(nodes)
    const edgeSummary = summarizeEdges(edges)
    const sortedLinks = Object.values(edgeSummary)
        .filter((summary) => !summary.isSelf)
        .sort((a, b) => b.count - a.count)
    const selfLinks = Object.values(edgeSummary).filter((summary) => summary.isSelf && summary.count > 0)

    const reportParts: string[] = [
        buildOverview(nodes, edges, edgeSummary),
        buildCoreNodeSection(nodes, nodeMap, edgeSummary),
        ...buildRelationDetailSection(sortedLinks, nodeMap),
    ]

    const selfLinkSection = buildSelfLinkSection(selfLinks, nodeMap)
    if (selfLinkSection) reportParts.push(selfLinkSection)

    if (sortedLinks.length > 0) {
        reportParts.push('\n【研判建议】\n网络中存在明确的关联链路，建议优先核实核心对象与高频交互对象之间的资金往来性质。')
    } else if (selfLinks.length > 0) {
        reportParts.push('\n【研判建议】\n当前主要为孤立节点的内部流转，建议扩大搜索范围或引入更多类型的关联数据（如同行、同住、同户）以发现潜在网络。')
    }

    return reportParts.join('\n')
}
