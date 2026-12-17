import type { FieldMappingRow } from './types'

export const toFieldMappingRows = (fieldDict: Record<string, string> = {}): FieldMappingRow[] => {
  return Object.entries(fieldDict)
    .map(([key, value]) => ({ key, value }))
    .sort((left, right) => left.key.localeCompare(right.key))
}

export const toFieldMappingDict = (rows: FieldMappingRow[]): Record<string, string> => {
  return rows.reduce<Record<string, string>>((dict, item) => {
    if (item.key) dict[item.key] = item.value
    return dict
  }, {})
}

export const filterFieldMappingRows = (
  rows: FieldMappingRow[],
  query: string
): FieldMappingRow[] => {
  const normalizedQuery = query.trim().toLowerCase()
  if (!normalizedQuery) return rows

  return rows.filter((field) => {
    return field.key.toLowerCase().includes(normalizedQuery)
      || field.value.toLowerCase().includes(normalizedQuery)
  })
}
