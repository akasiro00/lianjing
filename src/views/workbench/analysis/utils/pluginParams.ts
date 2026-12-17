import { downloadJsonFile, sanitizeDownloadFileName } from '@/utils/download'

export type PluginParamType = 'string' | 'text' | 'number' | 'boolean' | 'select' | 'date'

export interface PluginParamOption {
  label: string
  value: unknown
}

export interface PluginParamFieldDef {
  key?: string
  name?: string
  label?: string
  type?: PluginParamType | string
  default?: unknown
  required?: boolean
  options?: PluginParamOption[]
  description?: string
  placeholder?: string
  min?: number
  max?: number
  step?: number
}

export type PluginParamValues = Record<string, unknown>

export function getPluginParamKey(field: PluginParamFieldDef) {
  return String(field.key || field.name || '').trim()
}

export function normalizePluginParamFields(value: unknown): PluginParamFieldDef[] {
  if (!Array.isArray(value)) return []

  return value
    .filter((field): field is PluginParamFieldDef => !!field && typeof field === 'object')
    .filter(field => Boolean(getPluginParamKey(field)))
}

export function getPluginParamDefaultValue(field: PluginParamFieldDef) {
  if (field.default !== undefined) return field.default
  if (field.type === 'number') return 0
  if (field.type === 'boolean') return false
  return ''
}

export function buildPluginParamDefaults(fields: PluginParamFieldDef[] = []): PluginParamValues {
  return normalizePluginParamFields(fields).reduce<PluginParamValues>((defaults, field) => {
    defaults[getPluginParamKey(field)] = getPluginParamDefaultValue(field)
    return defaults
  }, {})
}

export function mergePluginParamValues(
  fields: PluginParamFieldDef[] = [],
  values: PluginParamValues = {},
) {
  return {
    ...buildPluginParamDefaults(fields),
    ...(values || {}),
  }
}

export const sanitizePluginParamFileName = sanitizeDownloadFileName

export function downloadPluginParams(fileName: string, params: PluginParamValues) {
  downloadJsonFile(fileName, params)
}
