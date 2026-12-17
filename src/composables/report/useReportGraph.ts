import { computed } from 'vue'

export function useReportGraph(currentDetailResult: any) {
    const isGenericGraph = computed(() => {
        let data = currentDetailResult.value?.data
        if (!data) return false

        if (Array.isArray(data) && data.length === 1 && typeof data[0] === 'object') {
            if ('nodes' in data[0] || data[0].nodes) {
                data = data[0]
            }
        }

        const valid = Array.isArray(data.nodes) && (Array.isArray(data.links) || Array.isArray(data.edges)) && data.nodes.length > 0
        return valid
    })

    const genericGraphData = computed(() => {
        let raw = currentDetailResult.value?.data
        if (!raw) return { nodes: [], edges: [] }

        if (Array.isArray(raw) && raw.length === 1 && raw[0].nodes) {
            raw = raw[0]
        }

        return {
            nodes: (raw.nodes || []).map((n: any) => ({
                id: n.id || n.name,
                name: n.name,
                type: n.category === 'root' ? 'company' : 'person',
                risk_score: n.value,
                data: n.data
            })),
            edges: (raw.links || []).map((l: any) => ({
                source: l.source,
                target: l.target,
                weight: l.value,
                label: l.label
            }))
        }
    })

    const fundsGraphData = computed(() => {
        let raw = currentDetailResult.value?.data
        if (!raw) return { nodes: [], edges: [] }

        if (Array.isArray(raw) && raw.length === 1 && raw[0].nodes) {
            raw = raw[0]
        }

        return {
            nodes: (raw.nodes || []).map((n: any) => ({
                id: n.id || n.name,
                name: n.name,
                type: n.isTarget ? 'company' : 'person',
                risk_score: n.value
            })),
            edges: (raw.links || []).map((l: any) => ({
                source: l.source,
                target: l.target,
                weight: l.value
            }))
        }
    })

    return {
        isGenericGraph,
        genericGraphData,
        fundsGraphData
    }
}
