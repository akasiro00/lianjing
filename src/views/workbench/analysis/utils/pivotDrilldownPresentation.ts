import type { ColumnDef } from '@/composables/useColumnResize'
import { getFieldLabel as getGlobalLabel } from '@/utils/fields'

const excludedKeys = ['id', 'case_id', 'extra_data', 'row_hash', 'created_at', 'updated_at']

export const createPivotDrilldownColumns = (rows: any[], dataType: string): ColumnDef[] => {
  if (!rows || rows.length === 0) return []

  return Object.keys(rows[0])
    .filter(key => !excludedKeys.includes(key))
    .map(key => ({
      key,
      label: getGlobalLabel(dataType, key),
      width: 150,
      visible: true,
      sortable: true,
    }))
}

export const createPivotDrilldownExportOptions = (
  caseId: string,
  dataType: string,
) => ({
  clientSide: true,
  fileName: `drilldown_${dataType}_${new Date().toISOString().slice(0, 10)}`,
  caseId,
  dataType,
})

export const getReverseTraceSubject = (row: any) => {
  return row.opponent_card_number || row.opponent_account || row.opponent_name
}

export const cloneDrilldownRow = (row: any) => JSON.parse(JSON.stringify(row))

export const findReverseTraceCenterRecordId = (rawRow: any, rows: any[]) => {
  const exactMatch = rows.find((item: any) => (
    item.transaction_time === rawRow.transaction_time
    && item.amount === rawRow.amount
    && (item.card_number === rawRow.card_number || item.account === rawRow.account)
  ))

  if (exactMatch) return exactMatch.id || exactMatch._result_id || null

  const rawTime = new Date(rawRow.transaction_time).getTime()
  let closestRecord: any | null = null
  let minTimeDiff = Infinity

  rows.forEach((item: any) => {
    const itemTime = new Date(item.transaction_time).getTime()
    const timeDiff = Math.abs(itemTime - rawTime)
    if (timeDiff < minTimeDiff) {
      minTimeDiff = timeDiff
      closestRecord = item
    }
  })

  if (closestRecord && minTimeDiff < 60000) {
    return closestRecord.id || closestRecord._result_id || null
  }

  return null
}

