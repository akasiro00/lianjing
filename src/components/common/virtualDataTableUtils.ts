export interface TableColumnLike {
  key: string
  label?: string
}

export function normalizeSortText(value: any): string {
  return String(value ?? '').trim()
}

export function getComparableSortValue(value: any): string | number {
  const text = normalizeSortText(value)
  if (!text) return ''

  const numericText = text.replace(/,/g, '')
  if (/^-?\d+(\.\d+)?$/.test(numericText)) {
    return Number(numericText)
  }

  const normalizedDate = text
    .replace(/[\u5e74\u6708]/g, '-')
    .replace(/\u65e5/g, '')
    .replace(/\./g, '-')
    .replace(/\//g, '-')
  const timestamp = new Date(normalizedDate).getTime()
  if (Number.isFinite(timestamp) && /\d{4}[-\u5e74/.]\d{1,2}/.test(text)) {
    return timestamp
  }

  return text
}

export function sanitizeCellText(value: any): string {
  return String(value ?? '').replace(/\t/g, ' ').replace(/\r?\n/g, ' ')
}

export function rowsToTsv(rows: any[], columns: TableColumnLike[], includeHeader: boolean): string {
  const lines: string[] = []
  if (includeHeader) {
    lines.push(columns.map((col) => sanitizeCellText(col.label || col.key)).join('\t'))
  }
  rows.forEach((row) => {
    lines.push(columns.map((col) => sanitizeCellText(row?.[col.key])).join('\t'))
  })
  return lines.join('\n')
}

export function firstTextValue(row: any, fields: string[]): { field: string; value: string } | null {
  for (const field of fields) {
    const value = String(row?.[field] ?? '').trim()
    if (value) return { field, value }
  }
  return null
}

export function getDateToken(row: any): string {
  const raw = String(row?.transaction_time || row?.trade_time || row?.trans_date || row?.date || '').trim()
  if (!raw) return ''

  const match = raw.match(/(\d{4})[\u5e74/\-.](\d{1,2})[\u6708/\-.](\d{1,2})/)
  if (match) {
    return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`
  }

  const parsed = new Date(raw)
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`
  }

  return raw.slice(0, 10)
}

export function getAmountToken(row: any): string {
  return String(row?.amount ?? row?.transaction_amount ?? '').replace(/,/g, '').trim()
}

export function escapeHtml(value: any): string {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char] || char))
}
