export function getPivotFilterDisplayValue(filterField: any): string {
  if (!filterField.values || filterField.values.length === 0) return '(全部)'
  if (filterField.values.length === 1) return filterField.values[0] === null ? '(空白)' : filterField.values[0]
  return `(多项: ${filterField.values.length})`
}
