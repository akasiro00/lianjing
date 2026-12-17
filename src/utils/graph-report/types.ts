export interface GraphNode {
    id: string | number
    name: string
    category?: number
    type?: string
    [key: string]: any
}

export interface GraphEdge {
    source: string | number
    target: string | number
    relation_type?: string
    weight?: number
    [key: string]: any
}

export interface GraphData {
    nodes: GraphNode[]
    edges?: GraphEdge[]
    links?: GraphEdge[]
}

export interface EdgeSummary {
    count: number
    types: Set<string>
    nodeA: string
    nodeB: string
    isSelf: boolean
}

export interface NodeFlow {
    in: number
    out: number
    net: number
}
