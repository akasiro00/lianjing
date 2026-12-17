import type { PivotFilterField } from '../../types/pivot'
import type { PivotDataTypeConfig } from './pivotDataConfig'
import {
  assertAllowedPivotFields,
  isSafePivotIdentifier,
  PIVOT_SYSTEM_FIELDS
} from './pivotFieldGuard'

export function applyPivotFilterFields(
  query: any,
  filterFields: PivotFilterField[] | undefined,
  allowedFields: Set<string>
): any {
  filterFields?.forEach(({ field, values, operator = 'in' }) => {
    assertAllowedPivotFields([field], allowedFields, '筛选条件')
    if (!values || values.length === 0) return

    switch (operator) {
      case 'in':
        query = query.whereIn(field, values)
        break
      case 'not_in':
        query = query.whereNotIn(field, values)
        break
      case 'equals':
        query = query.where(field, values[0])
        break
      case 'not_equals':
        query = query.whereNot(field, values[0])
        break
    }
  })

  return query
}

export function applyPivotGlobalSearch(
  query: any,
  globalSearch: string | undefined,
  typeConfig: PivotDataTypeConfig,
  allowedFields: Set<string>
): any {
  if (!globalSearch || !globalSearch.trim()) return query

  const rawTerms = globalSearch.trim().split(/\s+/).filter((term) => term.length > 0)
  const globalKeywords: string[] = []
  const columnFilters: Array<{ key: string; value: string }> = []

  rawTerms.forEach((term) => {
    const separatorIndex = term.indexOf(':') > -1 ? term.indexOf(':') : term.indexOf('：')
    if (separatorIndex > 0) {
      const fieldLabel = term.substring(0, separatorIndex)
      const value = term.substring(separatorIndex + 1)
      const field = typeConfig.fields.find((item) => item.key === fieldLabel || item.label === fieldLabel)
      if (field && value && allowedFields.has(field.key)) {
        columnFilters.push({ key: field.key, value })
        return
      }
    }
    globalKeywords.push(term)
  })

  columnFilters.forEach((filter) => {
    query = query.where(filter.key, 'like', `%${filter.value}%`)
  })

  const searchableFields = Array.from(allowedFields)
    .filter((field) => isSafePivotIdentifier(field))
    .filter((field) => !PIVOT_SYSTEM_FIELDS.includes(field))

  globalKeywords.forEach((keyword) => {
    query = query.where((builder: any) => {
      builder.whereRaw('extra_data LIKE ?', [`%${keyword}%`])
      searchableFields.forEach((field) => {
        builder.orWhere(field, 'like', `%${keyword}%`)
      })
    })
  })

  return query
}
