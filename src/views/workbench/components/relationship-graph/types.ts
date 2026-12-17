export type WorkbenchGraphId = string | number
export type WorkbenchGraphLayout = 'force' | 'circular'

export interface WorkbenchGraphNode {
  id: WorkbenchGraphId
  name?: string
  type?: string
  display_label?: string
  card_number?: string
  symbolSize?: number
  itemStyle?: Record<string, unknown>
  [key: string]: any
}

export interface WorkbenchGraphEdge {
  source: WorkbenchGraphId
  target: WorkbenchGraphId
  value?: string | number
  relation_type?: string
  lineStyle?: Record<string, unknown>
  [key: string]: any
}

export interface WorkbenchGraphData {
  nodes: WorkbenchGraphNode[]
  edges: WorkbenchGraphEdge[]
}

export interface WorkbenchGraphHighlightData {
  nodes: WorkbenchGraphNode[]
  edges: WorkbenchGraphEdge[]
}
