import type { PivotTableWidthOptions } from './types'

const DEFAULT_SELECT_COL_WIDTH = 40
const DEFAULT_INDEX_COL_WIDTH = 66
const DEFAULT_ROW_HEADER_WIDTH = 180
const DEFAULT_DATA_COL_WIDTH = 132

export function getPivotMinimumTableWidth(options: PivotTableWidthOptions): number {
  const selectionWidth = options.selectable
    ? (options.selectColumnWidth ?? DEFAULT_SELECT_COL_WIDTH) + (options.indexColumnWidth ?? DEFAULT_INDEX_COL_WIDTH)
    : 0
  const rowHeaderWidth = Math.max(1, options.rowFieldCount || 1) * (options.rowHeaderWidth ?? DEFAULT_ROW_HEADER_WIDTH)
  const dataWidth = Math.max(1, options.leafColumnCount || 1) * (options.dataColumnWidth ?? DEFAULT_DATA_COL_WIDTH)
  return Math.max(options.viewportWidth || 1000, selectionWidth + rowHeaderWidth + dataWidth)
}
