import type { GraphData, NodeFlow } from './types'

const directionText = (direction: string) => {
    if (direction === 'out') return '流出'
    if (direction === 'in') return '流入'
    return '复杂往来'
}

const buildNodeFlows = (data: GraphData) => {
    const nodeFlows: Record<string, NodeFlow> = {}
    const links = data.links || []

    data.nodes.forEach((node) => {
        const name = node.name || String(node.id)
        nodeFlows[name] = { in: 0, out: 0, net: 0 }
    })

    links.forEach((link) => {
        const source = link.sourceName || link.source
        const target = link.targetName || link.target
        const value = Number(link.value) || 0

        if (!nodeFlows[source]) nodeFlows[source] = { in: 0, out: 0, net: 0 }
        if (!nodeFlows[target]) nodeFlows[target] = { in: 0, out: 0, net: 0 }

        nodeFlows[source].out += value
        nodeFlows[target].in += value
    })

    Object.keys(nodeFlows).forEach((key) => {
        nodeFlows[key].net = nodeFlows[key].in - nodeFlows[key].out
    })

    return nodeFlows
}

const buildFocusSection = (
    rootTarget: string,
    nodeFlows: Record<string, NodeFlow>,
    direction: string,
) => {
    const parts = ['\n## 重点关注对象']
    const otherNodes = Object.keys(nodeFlows).filter((node) =>
        node !== rootTarget && !node.includes('回流') && !node.startsWith('Others_'),
    )

    if (direction === 'out') {
        const topReceivers = otherNodes
            .sort((a, b) => nodeFlows[b].in - nodeFlows[a].in)
            .slice(0, 3)
        if (topReceivers.length > 0) {
            const names = topReceivers.map((node) => `${node} (接收 ${nodeFlows[node].in.toLocaleString()})`).join('、')
            parts.push(`**主要资金接收方**：${names}。上述账户是资金流出的主要终点，建议核实其与目标账户的关系（如亲属、关联公司或异常交易对手）。`)
        }
        return parts
    }

    if (direction === 'in') {
        const topSenders = otherNodes
            .sort((a, b) => nodeFlows[b].out - nodeFlows[a].out)
            .slice(0, 3)
        if (topSenders.length > 0) {
            const names = topSenders.map((node) => `${node} (转入 ${nodeFlows[node].out.toLocaleString()})`).join('、')
            parts.push(`**主要资金来源方**：${names}。上述账户是资金的主要供给方，建议排查资金来源的合法性。`)
        }
        return parts
    }

    const topFlowNode = otherNodes
        .sort((a, b) => (nodeFlows[b].in + nodeFlows[b].out) - (nodeFlows[a].in + nodeFlows[a].out))
        .slice(0, 3)
    parts.push(`**核心关联账户**：${topFlowNode.join('、')}。这些账户与目标往来最为密切，是资金网络的中枢节点。`)
    return parts
}

const buildIntermediarySection = (
    rootTarget: string,
    nodeFlows: Record<string, NodeFlow>,
    totalVolume: number,
) => {
    const otherNodes = Object.keys(nodeFlows).filter((node) =>
        node !== rootTarget && !node.includes('回流') && !node.startsWith('Others_'),
    )
    const intermediaries = otherNodes.filter((node) => {
        const flow = nodeFlows[node]
        const total = flow.in + flow.out
        if (total < totalVolume * 0.05) return false

        const diff = Math.abs(flow.in - flow.out)
        return diff / total < 0.2
    })

    if (intermediaries.length === 0) return null
    return `\n**疑似“过桥”账户**：发现 ${intermediaries.slice(0, 3).join('、')} 等账户存在明显的资金“快进快出”特征（资金流入流出基本平衡），疑似充当资金通道或洗钱中介，建议重点落地排查。`
}

export const generateMoneyFlowReport = (
    rootTarget: string,
    data: GraphData,
    direction: string,
): string => {
    if (!data?.links?.length) {
        return '未发现相关资金流向数据。'
    }

    const links = data.links
    const reportParts: string[] = []
    const totalVolume = links.reduce((sum, link) => sum + (Number(link.value) || 0), 0)
    const nodeFlows = buildNodeFlows(data)

    reportParts.push('## 总体研判结论')
    reportParts.push(`目标账户【${rootTarget}】的资金呈现**${directionText(direction)}**特征。涉及相关账户 ${data.nodes.length} 个，累计交易金额 **${totalVolume.toLocaleString()}** 元。`)
    reportParts.push(data.nodes.length > 20
        ? '网络结构较为复杂，资金流转层级较多，建议重点关注前三层核心节点。'
        : '网络结构相对简单，资金链路清晰。')

    reportParts.push(...buildFocusSection(rootTarget, nodeFlows, direction))

    const intermediarySection = buildIntermediarySection(rootTarget, nodeFlows, totalVolume)
    if (intermediarySection) reportParts.push(intermediarySection)

    const cycles = data.nodes.filter((node) => node.name && node.name.includes('(回流)'))
    if (cycles.length > 0) {
        reportParts.push('\n## 风险预警')
        reportParts.push('检测到 **资金回流** 现象。部分资金经由多层流转后，最终回流至起始节点或其关联账户。这是典型的洗钱或虚假交易特征，请务必核实交易背景。')
    }

    reportParts.push('\n## 侦查建议')
    reportParts.push('1. **调取开户资料**：核实上述重点关注对象（尤其是大额接收方）的身份信息、开户行及预留手机号。')
    reportParts.push(`2. **核查关联性**：通过同户、同行、同住分析，查明重点对象与目标账户${rootTarget}的线下关联。`)
    reportParts.push('3. **落地核查**：对疑似“过桥”账户进行实地走访或税务核查，确认其是否有真实经营业务支撑大额资金流转。')

    return reportParts.join('\n')
}
