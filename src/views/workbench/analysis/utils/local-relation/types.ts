import type { RelationEvent } from '../transactionRelations'

export interface CashRelationBuildOptions {
  confidenceLevels?: string[]
  windowMode?: string
  windowHours?: number | string
  amountTolerance?: number | string
  enableCombination?: boolean
  maxRows?: number
}

export interface CashRelationEventGroups {
  transferEvents: RelationEvent[]
  cashEvents: RelationEvent[]
}
