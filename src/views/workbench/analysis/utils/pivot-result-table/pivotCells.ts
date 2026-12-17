import type { PivotResult } from '@/types/pivot'

export function buildPivotCellCache(result: PivotResult): Map<string, Record<string, number | null>> {
  const cache = new Map<string, Record<string, number | null>>()
  const { cells, subtotals } = result

  cells.forEach((cell) => {
    cache.set(`${cell.rowKey}||${cell.colKey}`, cell.values)
  })

  if (subtotals?.grandTotal?.[0]) {
    cache.set('__GRAND_TOTAL__||__GRAND_TOTAL__', subtotals.grandTotal[0].values)
  }

  if (subtotals?.rows) {
    Object.entries(subtotals.rows).forEach(([rowKey, rowSubtotals]) => {
      if (rowSubtotals?.[0]) {
        cache.set(`${rowKey}||__GRAND_TOTAL__`, rowSubtotals[0].values)
      }
    })
  }

  if (subtotals?.cols) {
    Object.entries(subtotals.cols).forEach(([colKey, colSubtotals]) => {
      if (colSubtotals?.[0]) {
        cache.set(`__GRAND_TOTAL__||${colKey}`, colSubtotals[0].values)
      }
    })
  }

  return cache
}

export function getPivotCellKey(rowKey: string, colKey: string): string {
  return JSON.stringify([rowKey, colKey])
}

export function formatPivotCellValue(value: number | null | undefined, emptyValueDisplay = '-'): string {
  if (value === null || value === undefined) return emptyValueDisplay
  return new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value)
}

export function getPivotCellToneClass(column: any): string {
  const text = `${column?.colKey ?? ''} ${column?.valueLabel ?? ''}`.toLowerCase()
  if (['转入', '收入', '收款', '入账', '贷方', 'credit', 'cr'].some((keyword) => text.includes(keyword))) {
    return 'is-income'
  }
  if (['转出', '支出', '付款', '出账', '借方', 'debit', 'dr'].some((keyword) => text.includes(keyword))) {
    return 'is-expense'
  }
  return ''
}
