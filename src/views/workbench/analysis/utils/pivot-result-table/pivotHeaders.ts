import type { PivotResult, PivotValueField } from '@/types/pivot'
import type { PivotHeaderCell, PivotHeaderRow, PivotLeafColumnNode } from './types'

export function buildPivotLeafColumnNodes(
  result: PivotResult,
  resolveValueLabel: (valueField: PivotValueField) => string
): PivotLeafColumnNode[] {
  const nodes: PivotLeafColumnNode[] = []
  const { colHeaders } = result
  const valueFields = result.config.valueFields

  colHeaders.keys.forEach((colKey) => {
    valueFields.forEach((valueField) => {
      nodes.push({
        colKey,
        valueField: valueField.field,
        aggregation: valueField.aggregation,
        valueLabel: resolveValueLabel(valueField),
        type: 'data'
      })
    })
  })

  if (result.config.showGrandTotal) {
    valueFields.forEach((valueField) => {
      nodes.push({
        colKey: '__GRAND_TOTAL__',
        valueField: valueField.field,
        aggregation: valueField.aggregation,
        valueLabel: resolveValueLabel(valueField),
        type: 'grand-total'
      })
    })
  }

  return nodes
}

export function getRenderedPivotColHeaders(result: PivotResult, levelIndex: number): PivotHeaderCell[] {
  const headers: PivotHeaderCell[] = []
  const { colHeaders } = result
  const valueCount = result.config.valueFields.length || 1

  if (colHeaders.keys.length === 0) return []

  let currentLabel = ''
  let colspan = 0

  colHeaders.keys.forEach((_, index) => {
    const label = colHeaders.labels[index][levelIndex]
    if (index === 0) {
      currentLabel = label
      colspan = valueCount
    } else if (label === currentLabel) {
      colspan += valueCount
    } else {
      headers.push({ label: currentLabel, colspan, isTotal: false })
      currentLabel = label
      colspan = valueCount
    }
  })

  headers.push({ label: currentLabel, colspan, isTotal: false })

  if (levelIndex === 0 && result.config.showGrandTotal) {
    headers.push({ label: '总计', colspan: valueCount, isTotal: true })
  }

  return headers
}

export function buildPivotHeaderRows(
  result: PivotResult,
  leafColumnNodes: PivotLeafColumnNode[],
  getFieldLabel: (field: string) => string
): PivotHeaderRow[] {
  const rows: PivotHeaderRow[] = []
  const colFields = result.config.columnFields
  const rowFields = result.config.rowFields
  const valueCount = result.config.valueFields.length
  const showValuesRow = valueCount > 1 || colFields.length === 0

  for (let index = 0; index < colFields.length; index += 1) {
    const isLastLevel = index === colFields.length - 1 && !showValuesRow
    const cornerCells: PivotHeaderCell[] = []

    if (isLastLevel) {
      let rowspan = result.rowHeaders.keys.length
      if (result.config.showGrandTotal) rowspan += 1

      rowFields.forEach((rowField) => {
        cornerCells.push({ label: getFieldLabel(rowField), colspan: 1, rowspan, cssClass: 'row-field-header' })
      })
      if (rowFields.length === 0) {
        cornerCells.push({ label: '', colspan: 1, rowspan, cssClass: '' })
      }
    } else {
      cornerCells.push({
        label: getFieldLabel(colFields[index]),
        colspan: Math.max(1, rowFields.length),
        rowspan: 1,
        cssClass: 'col-field-corner'
      })
    }

    rows.push({
      key: `col-level-${index}`,
      cornerCells,
      dataCells: getRenderedPivotColHeaders(result, index),
      isValuesRow: false
    })
  }

  if (showValuesRow) {
    const cornerCells: PivotHeaderCell[] = []
    rowFields.forEach((rowField) => {
      cornerCells.push({ label: getFieldLabel(rowField), colspan: 1, rowspan: 1, cssClass: 'row-field-header' })
    })
    if (rowFields.length === 0) {
      cornerCells.push({ label: '', colspan: 1, rowspan: 1, cssClass: '' })
    }

    const dataCells = leafColumnNodes.map((node, columnIndex) => ({
      key: `val-${columnIndex}`,
      label: node.valueLabel,
      colspan: 1,
      isTotal: node.type !== 'data'
    }))

    rows.push({
      key: 'values-row',
      cornerCells,
      dataCells,
      isValuesRow: true
    })
  }

  return rows
}
