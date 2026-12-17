import { shallowRef, type ComputedRef } from 'vue'

import type { PivotResult } from '@/types/pivot'
import {
  buildPivotCellCache,
  formatPivotCellValue,
  getPivotCellToneClass,
  type PivotLeafColumnNode,
  type PivotRenderedRow
} from '../utils/pivotResultTable'

interface UsePivotResultCellsOptions {
  result: ComputedRef<PivotResult>
  emptyValueDisplay: () => string
}

export function usePivotResultCells({
  result,
  emptyValueDisplay
}: UsePivotResultCellsOptions) {
  const cellDataCache = shallowRef<Map<string, Record<string, number | null>>>(new Map())

  const buildCellCache = () => {
    cellDataCache.value = buildPivotCellCache(result.value)
  }

  const clearCellCache = () => {
    cellDataCache.value.clear()
  }

  const getCellData = (rowKey: string, col: PivotLeafColumnNode) => {
    const alias = `agg_${col.valueField}_${(col.aggregation || 'SUM').toLowerCase()}`
    const key = `${rowKey}||${col.colKey}`
    const values = cellDataCache.value.get(key)
    return values?.[alias] ?? null
  }

  const formatValue = (row: PivotRenderedRow, col: PivotLeafColumnNode) => {
    return formatPivotCellValue(getCellData(row.key, col), emptyValueDisplay())
  }

  const isNegative = (row: PivotRenderedRow, col: PivotLeafColumnNode) => {
    const value = getCellData(row.key, col)
    return value !== null && value < 0
  }

  const hasData = (row: PivotRenderedRow, col: PivotLeafColumnNode) => {
    const value = getCellData(row.key, col)
    return value !== null && value !== undefined
  }

  const hasDrillableData = (row: PivotRenderedRow, col: PivotLeafColumnNode) => {
    return hasData(row, col) && row.type !== 'grand-total' && col.type !== 'grand-total'
  }

  return {
    buildCellCache,
    clearCellCache,
    formatValue,
    isNegative,
    hasData,
    hasDrillableData,
    getCellToneClass: getPivotCellToneClass
  }
}
