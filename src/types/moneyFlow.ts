export type MoneyFlowDirection = 'out' | 'in' | 'both'

export interface MoneyFlowNode {
  id: string
  name: string
  displayName?: string
  [key: string]: any
}

export interface MoneyFlowLink {
  source: string
  target: string
  sourceName?: string
  targetName?: string
  value: number
  count?: number
  [key: string]: any
}

export interface MoneyFlowChartData {
  nodes: MoneyFlowNode[]
  links: MoneyFlowLink[]
}

export interface MoneyFlowLinkEvent {
  source: string
  target: string
  event: MouseEvent
}
