import type { PivotCell, PivotConfig, PivotValueField } from '../../types/pivot'

export const PIVOT_AGGREGATION_SQL: Record<string, string> = {
  SUM: 'SUM',
  COUNT: 'COUNT',
  AVG: 'AVG',
  MAX: 'MAX',
  MIN: 'MIN'
}

export function getPivotAggregationAlias(field: string, aggregation: string): string {
  return `agg_${field}_${aggregation.toLowerCase()}`
}

export function formatPivotFieldLabel(field: string): string {
  return field
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export function mapPivotColumnType(dbType: string): string {
  const type = (dbType || '').toLowerCase()
  if (type.includes('int') || type.includes('decimal') || type.includes('numeric') || type.includes('real')) {
    return 'number'
  }
  if (type.includes('bool')) {
    return 'boolean'
  }
  if (type.includes('date') || type.includes('time')) {
    return 'date'
  }
  return 'string'
}

export function transformToPivotData(
  rawData: any[],
  config: PivotConfig
): { rowHeaders: any; colHeaders: any; cells: PivotCell[] } {
  const { rowFields, columnFields, valueFields } = config
  const rowKeysSet = new Set<string>()
  const colKeysSet = new Set<string>()
  const cellMap = new Map<string, PivotCell>()

  rawData.forEach((row) => {
    const rowKey = rowFields.length > 0
      ? rowFields.map((field: string) => String(row[field] ?? '__NULL__')).join('||')
      : '__ALL__'

    const colKey = columnFields.length > 0
      ? columnFields.map((field: string) => String(row[field] ?? '__NULL__')).join('||')
      : '__ALL__'

    rowKeysSet.add(rowKey)
    colKeysSet.add(colKey)

    const values: Record<string, number | null> = {}
    valueFields.forEach(({ field, aggregation }: PivotValueField) => {
      const alias = getPivotAggregationAlias(field, aggregation)
      values[alias] = row[alias] !== null && row[alias] !== undefined ? Number(row[alias]) : null
      // AVG 需要按原始记录数加权求小计，随行携带隐藏的计数别名（仅内部使用，渲染/导出按别名取值不受影响）
      if (aggregation === 'AVG') {
        const cntRaw = row[`${alias}__cnt`]
        if (cntRaw !== null && cntRaw !== undefined) {
          values[`${alias}__cnt`] = Number(cntRaw)
        }
      }
    })

    cellMap.set(`${rowKey}||${colKey}`, {
      rowKey,
      colKey,
      values,
      count: Number(row.agg__rows ?? row[`agg_${valueFields[0]?.field}_count`] ?? 1) || 1
    })
  })

  const sortedRowKeys = Array.from(rowKeysSet).sort()
  const sortedColKeys = Array.from(colKeysSet).sort()
  const rowHeaders = {
    keys: sortedRowKeys,
    labels: sortedRowKeys.map((key) =>
      key === '__ALL__' ? ['\u5168\u90e8'] : key.split('||').map((value) => value === '__NULL__' ? null : value)
    )
  }
  const colHeaders = {
    keys: sortedColKeys,
    labels: sortedColKeys.map((key) =>
      key === '__ALL__' ? ['\u5168\u90e8'] : key.split('||').map((value) => value === '__NULL__' ? null : value)
    )
  }

  const cells: PivotCell[] = []
  rowHeaders.keys.forEach((rowKey) => {
    colHeaders.keys.forEach((colKey) => {
      const cell = cellMap.get(`${rowKey}||${colKey}`)
      if (cell) cells.push(cell)
    })
  })

  return { rowHeaders, colHeaders, cells }
}

interface SubtotalAccumulator {
  sum: number
  max: number
  min: number
  weightedSum: number
  weightSum: number
  count: number
}

const createAccumulator = (): SubtotalAccumulator => ({
  sum: 0,
  max: Number.NEGATIVE_INFINITY,
  min: Number.POSITIVE_INFINITY,
  weightedSum: 0,
  weightSum: 0,
  count: 0
})

function accumulate(acc: SubtotalAccumulator, value: number, weight: number | null): void {
  acc.sum += value
  if (value > acc.max) acc.max = value
  if (value < acc.min) acc.min = value
  acc.count += 1
  if (weight !== null && Number.isFinite(weight) && weight > 0) {
    acc.weightedSum += value * weight
    acc.weightSum += weight
  }
}

function finalizeAccumulator(acc: SubtotalAccumulator | undefined, aggregation: string): number | null {
  if (!acc || acc.count === 0) return null
  switch (aggregation) {
    case 'MAX':
      return acc.max
    case 'MIN':
      return acc.min
    case 'AVG':
      // 有权重（每单元格的原始记录数）时按 sum(avg_i*cnt_i)/sum(cnt_i) 精确合并；
      // 无权重（物化视图等旧数据路径）退化为单元格均值的简单平均
      return acc.weightSum > 0 ? acc.weightedSum / acc.weightSum : acc.sum / acc.count
    default:
      return acc.sum
  }
}

export function calculatePivotSubtotals(
  data: { rowHeaders: any; colHeaders: any; cells: PivotCell[] },
  config: PivotConfig
): { rows?: any; cols?: any; grandTotal?: any } {
  if (!config.showSubtotals && !config.showGrandTotal) {
    return {}
  }

  const { cells } = data
  const { valueFields } = config
  const aliases = valueFields.map(({ field, aggregation }: PivotValueField) => ({
    alias: getPivotAggregationAlias(field, aggregation),
    aggregation
  }))

  const rowAcc = new Map<string, Map<string, SubtotalAccumulator>>()
  const colAcc = new Map<string, Map<string, SubtotalAccumulator>>()
  const grandAcc = new Map<string, SubtotalAccumulator>()

  const bump = (store: Map<string, SubtotalAccumulator>, alias: string, value: number, weight: number | null) => {
    let acc = store.get(alias)
    if (!acc) {
      acc = createAccumulator()
      store.set(alias, acc)
    }
    accumulate(acc, value, weight)
  }

  for (const cell of cells) {
    let rowStore: Map<string, SubtotalAccumulator> | undefined
    let colStore: Map<string, SubtotalAccumulator> | undefined
    if (config.showSubtotals) {
      rowStore = rowAcc.get(cell.rowKey)
      if (!rowStore) {
        rowStore = new Map()
        rowAcc.set(cell.rowKey, rowStore)
      }
      colStore = colAcc.get(cell.colKey)
      if (!colStore) {
        colStore = new Map()
        colAcc.set(cell.colKey, colStore)
      }
    }

    for (const { alias, aggregation } of aliases) {
      const value = cell.values[alias]
      if (value === null || value === undefined) continue
      const weight = aggregation === 'AVG' ? cell.values[`${alias}__cnt`] ?? null : null
      if (rowStore) bump(rowStore, alias, value, weight)
      if (colStore) bump(colStore, alias, value, weight)
      if (config.showGrandTotal) bump(grandAcc, alias, value, weight)
    }
  }

  const finalizeStore = (store: Map<string, SubtotalAccumulator> | undefined): Record<string, number | null> => {
    const values: Record<string, number | null> = {}
    for (const { alias, aggregation } of aliases) {
      values[alias] = finalizeAccumulator(store?.get(alias), aggregation)
    }
    return values
  }

  const subtotals: any = {}
  if (config.showSubtotals) {
    subtotals.rows = {}
    rowAcc.forEach((store, rowKey) => {
      subtotals.rows[rowKey] = [{
        rowKey,
        colKey: '__SUBTOTAL__',
        values: finalizeStore(store)
      }]
    })

    subtotals.cols = {}
    colAcc.forEach((store, colKey) => {
      subtotals.cols[colKey] = [{
        rowKey: '__SUBTOTAL__',
        colKey,
        values: finalizeStore(store)
      }]
    })
  }

  if (config.showGrandTotal) {
    subtotals.grandTotal = [{
      rowKey: '__GRAND_TOTAL__',
      colKey: '__GRAND_TOTAL__',
      values: finalizeStore(grandAcc)
    }]
  }

  return subtotals
}
