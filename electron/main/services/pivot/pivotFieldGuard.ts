import type { PivotDataTypeConfig } from './pivotDataConfig'

export const PIVOT_SYSTEM_FIELDS = ['id', 'case_id', 'extra_data', 'row_hash', 'created_at', 'updated_at']

export function isSafePivotIdentifier(field: string): boolean {
  return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(field)
}

export function getAllowedPivotFieldSet(typeConfig: PivotDataTypeConfig): Set<string> {
  const allowed = new Set<string>(PIVOT_SYSTEM_FIELDS)

  typeConfig.fields.forEach(field => {
    if (isSafePivotIdentifier(field.key)) {
      allowed.add(field.key)
    }
  })

  return allowed
}

export async function extendAllowedPivotFieldsFromTable(
  knex: any,
  tableName: string,
  allowedFields: Set<string>
): Promise<void> {
  if (!isSafePivotIdentifier(tableName)) {
    throw new Error(`Invalid pivot table name: ${tableName}`)
  }

  const columns = await knex.raw(`PRAGMA table_info(${tableName})`)

  columns.forEach((column: any) => {
    const columnName = String(column?.name || '')
    if (isSafePivotIdentifier(columnName)) {
      allowedFields.add(columnName)
    }
  })
}

export function assertAllowedPivotFields(fields: string[], allowedFields: Set<string>, context: string): void {
  const invalid = fields.filter(field => !isSafePivotIdentifier(field) || !allowedFields.has(field))

  if (invalid.length > 0) {
    throw new Error(`${context} contains invalid fields: ${invalid.join(', ')}`)
  }
}
