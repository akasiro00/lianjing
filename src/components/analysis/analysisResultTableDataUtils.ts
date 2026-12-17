import { getFieldLabel } from '@/utils/fields'

export const normalizeAnalysisResultData = (source: any): any[] => {
  let raw = source

  if (raw === null || raw === undefined) return []

  if (raw && !Array.isArray(raw) && typeof raw === 'object' && Array.isArray(raw.data)) {
    raw = raw.data
  }

  if (Array.isArray(raw) && raw.length === 1 && raw[0] && typeof raw[0] === 'object') {
    const keys = Object.keys(raw[0])
    if (keys.includes('data') && Array.isArray(raw[0].data)) {
      raw = raw[0].data
    }
  }

  if (raw && !Array.isArray(raw) && typeof raw === 'object' && Array.isArray(raw.nodes)) {
    return raw.nodes
  }

  return Array.isArray(raw) ? raw : []
}

export const normalizeServerRows = (rows: any[], total: number) => {
  let data = rows
  let normalizedTotal = total

  if (Array.isArray(data) && data.length === 1 && data[0] && typeof data[0] === 'object') {
    const item = data[0]
    const keys = Object.keys(item)

    if (keys.includes('data') && Array.isArray(item.data)) {
      data = item.data
      normalizedTotal = data.length
    } else if (item.highlights && Array.isArray(item.highlights)) {
      data = item.highlights
      normalizedTotal = data.length
    } else if (item.nodes && Array.isArray(item.nodes)) {
      data = item.nodes
      normalizedTotal = data.length
    }
  }

  return {
    data,
    total: normalizedTotal
  }
}

export const filterAnalysisRows = (source: any[], keyword: string) => {
  if (!keyword) return [...source]

  const lower = keyword.toLowerCase()
  return source.filter(row => Object.values(row).some(val => String(val).toLowerCase().includes(lower)))
}

export const sortAnalysisRows = (source: any[], sortProp: string, sortOrder: string) => {
  if (!sortProp || !sortOrder) return source

  return [...source].sort((a, b) => {
    const valA = a[sortProp]
    const valB = b[sortProp]
    if (valA === valB) return 0

    const isAsc = sortOrder === 'ascending'
    const numA = Number(valA)
    const numB = Number(valB)
    if (!Number.isNaN(numA) && !Number.isNaN(numB) && valA !== '' && valB !== '') {
      return isAsc ? numA - numB : numB - numA
    }

    return isAsc
      ? String(valA || '').localeCompare(String(valB || ''))
      : String(valB || '').localeCompare(String(valA || ''))
  })
}

export const buildAnalysisTableColumns = (data: any[], meta: any) => {
  if (!data || data.length === 0) return []

  const firstRow = data[0]
  if (!firstRow || typeof firstRow !== 'object') return []

  const keys = Object.keys(firstRow)
  if (!keys || keys.length === 0) return []

  const getLabel = (key: string) => {
    if (meta?.columns?.[key]) {
      return meta.columns[key]
    }

    return getFieldLabel(null, key)
  }

  return keys
    .filter(key => !key.startsWith('_'))
    .map(key => ({
      key,
      label: getLabel(key),
      minWidth: key === 'id' ? 200 : 120,
      sortable: true,
      visible: true
    }))
}

export const formatAnalysisTableValue = (value: any) => {
  if (value === null || value === undefined) return '-'
  if (typeof value === 'object') {
    try {
      const text = JSON.stringify(value)
      return text.length > 100 ? `${text.substring(0, 100)}...` : text
    } catch (error) {
      return '[Complex Object]'
    }
  }

  return String(value)
}
