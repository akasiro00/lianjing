import type { MoneyFlowChartData, MoneyFlowLink, MoneyFlowNode } from '@/types/moneyFlow'
import type { MoneyFlowSankeyChartType } from '../utils/moneyFlowSankeyData'

export type { MoneyFlowChartData, MoneyFlowLink, MoneyFlowNode, MoneyFlowSankeyChartType }

export interface MoneyFlowNodePosition {
  x: number
  y: number
  fixed: boolean
}

export interface MoneyFlowSankeyCategory {
  name: string
}

export interface MoneyFlowSankeyNode extends MoneyFlowNode {
  totalValue?: number
  degree?: number
  category?: number
  bcScore?: number
  isSuspicious?: boolean
  riskLevel?: string
  itemStyle?: Record<string, unknown>
}

export interface MoneyFlowSankeyLink extends MoneyFlowLink {
  name?: string
}

