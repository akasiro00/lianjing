import type { FieldInfo, PivotConfig, PivotValueField } from '@/types/pivot'
import { getFieldLabel as getGlobalLabel } from '@/utils/fields'

export function resolvePivotFieldLabel(dataType: string, field: string, availableFields: FieldInfo[] = []): string {
  const globalLabel = getGlobalLabel(dataType, field)
  if (globalLabel && globalLabel !== field) {
    return globalLabel
  }

  const fieldInfo = availableFields.find((item) => item.field === field)
  return fieldInfo?.label || field
}

export function resolvePivotValueFieldLabel(config: PivotConfig, valueField: PivotValueField): string {
  const globalLabel = getGlobalLabel(config.dataType, valueField.field)
  return globalLabel && globalLabel !== valueField.field
    ? globalLabel
    : valueField.label || valueField.field
}
