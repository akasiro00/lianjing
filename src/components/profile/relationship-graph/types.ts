export type RelationshipGraphId = string | number

export interface RelationshipNode {
  id: RelationshipGraphId
  name?: string
  type?: string
  risk_score?: number
  itemStyle?: Record<string, unknown>
  [key: string]: any
}

export interface RelationshipEdge {
  source: RelationshipGraphId
  target: RelationshipGraphId
  weight?: number
  created_at?: string | number | Date | null
  lineStyle?: Record<string, unknown>
  [key: string]: any
}

export interface RelationshipGraphData {
  nodes: RelationshipNode[]
  edges: RelationshipEdge[]
}

export interface RelationshipPathData {
  nodes: RelationshipNode[]
  edges: RelationshipEdge[]
}
