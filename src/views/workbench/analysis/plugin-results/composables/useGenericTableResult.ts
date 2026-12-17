import { computed, h, type Ref } from 'vue'
import { ElButton } from 'element-plus'
import { usePagedResultRows } from './usePagedResultRows'
import { formatAmount, hasDetailRows } from '../utils/pluginResultPresentation'

export interface GenericResultColumn {
  key: string
  label?: string
  width?: number | string
  minWidth?: number | string
  align?: string
}

export type GenericResultRow = Record<string, any>

interface UseGenericTableResultOptions {
  rows: Ref<GenericResultRow[]>
  columns: Ref<GenericResultColumn[]>
  openDetail: (row: GenericResultRow) => void
}

const formatGenericCellValue = (row: GenericResultRow, column: GenericResultColumn) => {
  const value = row?.[column.key]
  if (Array.isArray(value)) return value.join('、') || '-'
  if (value === null || value === undefined || value === '') return '-'
  if (typeof value === 'number') {
    if (/amount|金额|total/i.test(column.key)) return formatAmount(value)
    if (/ratio|比例|占比/i.test(column.key)) return value.toFixed(2)
  }
  return String(value)
}

export function useGenericTableResult({
  rows,
  columns,
  openDetail,
}: UseGenericTableResultOptions) {
  const { currentPage, pageSize, pagedRows } = usePagedResultRows(rows, 100)
  const hasDrilldown = computed(() => rows.value.some(hasDetailRows))

  const v2Columns = computed(() => {
    const result: any[] = columns.value.map((column) => ({
      key: column.key,
      dataKey: column.key,
      title: column.label || column.key,
      width: Number(column.width || column.minWidth || 140),
      align: column.align || 'center',
      cellRenderer: ({ rowData }: { rowData: GenericResultRow }) => formatGenericCellValue(rowData, column),
    }))

    if (hasDrilldown.value) {
      result.push({
        key: '__detail',
        dataKey: '__detail',
        title: '明细',
        width: 90,
        align: 'center',
        cellRenderer: ({ rowData }: { rowData: GenericResultRow }) => {
          if (!hasDetailRows(rowData)) return '-'

          return h(
            ElButton,
            {
              link: true,
              type: 'primary',
              onClick: (event: Event) => {
                event.stopPropagation()
                openDetail(rowData)
              },
            },
            () => '查看',
          )
        },
      })
    }

    return result
  })

  return {
    currentPage,
    pageSize,
    pagedRows,
    v2Columns,
  }
}
