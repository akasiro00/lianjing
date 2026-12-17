import ExcelJS from 'exceljs'
import type { PivotCell, PivotResult, PivotValueField } from '../../types/pivot'
import { getPivotAggregationAlias } from './pivotResultBuilder'

const HEADER_FILL = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFF5F7FA' } }
const TOTAL_FILL = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFF0F9EB' } }
const THIN_BORDER = {
  top: { style: 'thin' as const },
  left: { style: 'thin' as const },
  bottom: { style: 'thin' as const },
  right: { style: 'thin' as const }
}

function applyHeaderStyle(cell: ExcelJS.Cell) {
  cell.font = { bold: true }
  cell.fill = HEADER_FILL
  cell.border = THIN_BORDER
  cell.alignment = { horizontal: 'center' }
}

function applyBodyStyle(cell: ExcelJS.Cell, align: 'left' | 'right' | 'center' = 'left') {
  cell.border = THIN_BORDER
  cell.alignment = { horizontal: align }
}

function getValueNumberFormat(valueField: PivotValueField) {
  if (valueField.aggregation === 'COUNT') return '0'
  if (valueField.aggregation === 'AVG') return '0.00'
  return '#,##0.00'
}

function getPivotValue(cellData: PivotCell | undefined, valueField: PivotValueField) {
  const alias = getPivotAggregationAlias(valueField.field, valueField.aggregation)
  const value = cellData?.values?.[alias]
  return value !== null && value !== undefined ? value : ''
}

export async function exportPivotResultToExcel(filePath: string, result: PivotResult): Promise<boolean> {
  try {
    const workbook = new ExcelJS.Workbook()
    const worksheet = workbook.addWorksheet('透视表')
    const { config, rowHeaders, colHeaders, cells, subtotals } = result
    const { valueFields } = config

    const rowFieldCount = rowHeaders.keys.length > 0 ? rowHeaders.labels[0]?.length || 1 : 1
    const colFieldCount = colHeaders.keys.length > 0 ? colHeaders.labels[0]?.length || 1 : 1

    for (let i = 0; i < rowFieldCount; i += 1) {
      worksheet.getColumn(i + 1).width = 20
    }

    for (let level = 0; level < colFieldCount; level += 1) {
      const row = worksheet.getRow(level + 1)

      for (let c = 0; c < rowFieldCount; c += 1) {
        const cell = row.getCell(c + 1)
        cell.value = level === colFieldCount - 1 ? config.rowFields[c] : ''
        applyHeaderStyle(cell)
      }

      colHeaders.keys.forEach((_colKey: string, colIndex: number) => {
        const cell = row.getCell(rowFieldCount + colIndex + 1)
        cell.value = colHeaders.labels[colIndex]?.[level] || ''
        applyHeaderStyle(cell)
      })
    }

    if (valueFields.length > 1) {
      const valueRow = worksheet.getRow(colFieldCount + 1)
      for (let c = 0; c < rowFieldCount; c += 1) {
        const cell = valueRow.getCell(c + 1)
        cell.value = config.rowFields[c]
        applyHeaderStyle(cell)
      }

      colHeaders.keys.forEach((_colKey: string, colIndex: number) => {
        valueFields.forEach((valueField: PivotValueField, valueIndex: number) => {
          const cell = valueRow.getCell(rowFieldCount + colIndex * valueFields.length + valueIndex + 1)
          cell.value = valueField.label || valueField.field
          applyHeaderStyle(cell)
        })
      })
    }

    let dataRowIndex = colFieldCount + (valueFields.length > 1 ? 1 : 0)

    rowHeaders.keys.forEach((rowKey: string, rowIndex: number) => {
      const row = worksheet.getRow(dataRowIndex + 1)
      const rowLabels = rowHeaders.labels[rowIndex]

      rowLabels?.forEach((label: string, labelIndex: number) => {
        const cell = row.getCell(labelIndex + 1)
        cell.value = label || ''
        applyBodyStyle(cell)
      })

      colHeaders.keys.forEach((colKey: string, colIndex: number) => {
        const cellData = cells.find((cell: PivotCell) => cell.rowKey === rowKey && cell.colKey === colKey)

        valueFields.forEach((valueField: PivotValueField, valueIndex: number) => {
          const cell = row.getCell(rowFieldCount + colIndex * valueFields.length + valueIndex + 1)
          cell.value = getPivotValue(cellData, valueField)
          cell.numFmt = getValueNumberFormat(valueField)
          applyBodyStyle(cell, 'right')
        })
      })

      dataRowIndex += 1
    })

    if (config.showGrandTotal && subtotals?.grandTotal) {
      const totalRow = worksheet.getRow(dataRowIndex + 1)
      const labelCell = totalRow.getCell(1)
      labelCell.value = '总计'
      labelCell.font = { bold: true }
      labelCell.fill = TOTAL_FILL

      const grandTotal = subtotals.grandTotal[0]
      colHeaders.keys.forEach((_colKey: string, colIndex: number) => {
        valueFields.forEach((valueField: PivotValueField, valueIndex: number) => {
          const cell = totalRow.getCell(rowFieldCount + colIndex * valueFields.length + valueIndex + 1)
          cell.value = getPivotValue(grandTotal, valueField)
          cell.font = { bold: true }
          cell.fill = TOTAL_FILL
        })
      })
    }

    worksheet.views = [{
      state: 'frozen',
      xSplit: rowFieldCount,
      ySplit: colFieldCount + (valueFields.length > 1 ? 1 : 0)
    }]

    await workbook.xlsx.writeFile(filePath)
    return true
  } catch (error) {
    console.error('导出透视表失败:', error)
    throw error
  }
}
