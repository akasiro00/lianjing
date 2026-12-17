export interface PivotLeafColumnNode {
  colKey: string
  valueField: string
  aggregation: string
  valueLabel: string
  type: 'data' | 'grand-total'
}

export interface PivotRenderedRow {
  key: string
  labels: string[]
  type: 'data' | 'grand-total'
  rowspans?: number[]
}

export interface PivotHeaderCell {
  key?: string
  label: string
  colspan: number
  rowspan?: number
  cssClass?: string
  isTotal?: boolean
}

export interface PivotHeaderRow {
  key: string
  cornerCells: PivotHeaderCell[]
  dataCells: PivotHeaderCell[]
  isValuesRow: boolean
}

export interface PivotTableWidthOptions {
  selectable?: boolean
  rowFieldCount: number
  leafColumnCount: number
  viewportWidth?: number
  selectColumnWidth?: number
  indexColumnWidth?: number
  rowHeaderWidth?: number
  dataColumnWidth?: number
}
