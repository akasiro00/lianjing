import { ElMessage } from 'element-plus'
import type { ColumnDef } from '@/composables/useColumnResize'
import {
  rowsToTsv as buildRowsToTsv,
  sanitizeCellText,
} from './virtualDataTableUtils'

export const copyTextToClipboard = async (text: string) => {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  document.body.removeChild(textarea)
}

export const copyVirtualTableCell = async (value: unknown) => {
  await copyTextToClipboard(sanitizeCellText(value))
  ElMessage.success('已复制单元格文本')
}

export const copyVirtualTableRows = async (options: {
  rows: any[]
  columns: ColumnDef[]
  includeHeader: boolean
  successMessage: string
  warnAllFiltered?: boolean
}) => {
  if (options.warnAllFiltered) {
    ElMessage.warning('已全选筛选结果时，复制操作仅复制当前已加载的数据行')
  }

  if (options.rows.length === 0) {
    ElMessage.warning('没有可复制的数据行')
    return
  }

  await copyTextToClipboard(buildRowsToTsv(options.rows, options.columns, options.includeHeader))
  ElMessage.success(options.successMessage)
}

