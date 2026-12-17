import type { FieldDefinition, ImportErrorFile } from './importErrorTypes'

export const cloneImportErrorValue = <T>(value: T): T => JSON.parse(JSON.stringify(value))

const getFileName = (path: string) => path.split(/[\\/]/).pop() || path

export const buildLocalErrors = (errors: any[]): ImportErrorFile[] =>
  errors.map((item, index) => ({
    key: `file_${index}`,
    fileName: getFileName(item.file) + (item.sheetName ? ` (${item.sheetName})` : ''),
    originalPath: item.file,
    sheetName: item.sheetName,
    dataType: item.dataType,
    importedCount: typeof item.importedCount === 'number' ? item.importedCount : undefined,
    errors: cloneImportErrorValue(item.errors),
  }))

export const resolveErrorColumns = (
  fileError: ImportErrorFile,
  fieldDefinitionsMap?: Record<string, FieldDefinition[]>,
): FieldDefinition[] => {
  if (fieldDefinitionsMap && fileError.dataType && fieldDefinitionsMap[fileError.dataType]) {
    return fieldDefinitionsMap[fileError.dataType]
  }

  const firstRow = fileError.errors?.[0]?.row
  if (!firstRow) return []

  return Object.keys(firstRow)
    .filter((key) => key !== 'row_hash' && key !== 'extra_data')
    .map((key) => ({ key, label: key, required: false }))
}

export const buildErrorTableColumns = (
  fileError: ImportErrorFile,
  fieldDefinitionsMap?: Record<string, FieldDefinition[]>,
) => [
  {
    key: 'reason',
    label: '错误原因',
    width: 200,
    minWidth: 180,
  },
  ...resolveErrorColumns(fileError, fieldDefinitionsMap).map((column) => ({
    key: column.key,
    label: column.label,
    width: 150,
    minWidth: 120,
    required: column.required,
  })),
]

export const isEditableField = (errorRow: any, fieldKey: string) => {
  if (Array.isArray(errorRow.errorKeys)) {
    return errorRow.errorKeys.includes(fieldKey)
  }

  if (Array.isArray(errorRow.errorFields)) {
    return errorRow.errorFields.includes(fieldKey)
  }

  return errorRow.errorFields === undefined
}

export const cloneCorrectedRows = (fileError: ImportErrorFile) =>
  cloneImportErrorValue(fileError.errors.map((error) => error.row))
