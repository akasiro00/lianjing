import type { PivotResult } from '@/types/pivot'
import type { PivotRenderedRow } from './types'

export function buildPivotRenderedRows(result: PivotResult): PivotRenderedRow[] {
  const rows: PivotRenderedRow[] = []
  const rowFields = result.config.rowFields

  result.rowHeaders.keys.forEach((rowKey, index) => {
    rows.push({
      key: rowKey,
      labels: result.rowHeaders.labels[index],
      type: 'data'
    })
  })

  if (result.config.showGrandTotal) {
    rows.push({
      key: '__GRAND_TOTAL__',
      labels: rowFields.map((_, index) => index === rowFields.length - 1 ? '总计' : ''),
      type: 'grand-total'
    })
  }

  return rows
}
