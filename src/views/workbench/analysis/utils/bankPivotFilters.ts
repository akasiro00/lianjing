export const buildBankPivotFilterFields = (
  sourceRowIds: string[],
  filters: Record<string, any> = {}
) => {
  const result: Array<{ field: string; values: any[]; operator: 'in' | 'equals' }> = []
  if (sourceRowIds.length > 0) {
    result.push({ field: 'id', values: sourceRowIds, operator: 'in' })
  }

  Object.entries(filters || {}).forEach(([field, rawValue]) => {
    if (field.startsWith('__')) return
    const values = Array.isArray(rawValue) ? rawValue : [rawValue]
    const cleanValues = values.filter((value) => value !== undefined && value !== null && String(value).trim() !== '')
    if (cleanValues.length > 0) {
      result.push({
        field,
        values: cleanValues,
        operator: cleanValues.length > 1 ? 'in' : 'equals'
      })
    }
  })

  return result
}

export const buildBankDataFilters = (
  sourceRowIds: string[],
  filters: Record<string, any> = {}
): Record<string, any> => {
  const result: Record<string, any> = {}
  if (sourceRowIds.length > 0) {
    result.id = sourceRowIds
  }

  Object.entries(filters || {}).forEach(([field, rawValue]) => {
    if (field.startsWith('__')) return
    if (rawValue === undefined || rawValue === null || rawValue === '') return
    result[field] = rawValue
  })

  return result
}
