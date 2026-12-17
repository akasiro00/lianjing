import type { Template } from '@/utils/templateManager'
import { isHeaderToFieldTemplate } from '@/utils/templates/templateIds'

export interface AdapterValidationSheet {
  filePath: string
  sheetName?: string
  headers?: string[]
  adapterId?: string
  recommendedTemplateId?: string
  error?: string
}

const getTemplateSourceHeaders = (template: Template): Set<string> => {
  if (isHeaderToFieldTemplate(template)) return new Set(Object.keys(template.mappings || {}))
  return new Set(Object.values(template.mappings || {})
    .flatMap(value => (Array.isArray(value) ? value : [value]))
    .map(value => String(value)))
}

export const unwrapInspectedSheets = (result: unknown): AdapterValidationSheet[] => {
  if (Array.isArray(result)) return result as AdapterValidationSheet[]
  if (result && typeof result === 'object') {
    const response = result as { success?: boolean; data?: unknown }
    if (response.success && Array.isArray(response.data)) return response.data as AdapterValidationSheet[]
  }
  return []
}

export const selectAdapterValidationSheet = (
  sheets: AdapterValidationSheet[],
  template: Template,
): AdapterValidationSheet | null => {
  const sourceHeaders = getTemplateSourceHeaders(template)
  const candidates = sheets.filter(sheet => !sheet.error && (sheet.headers?.length || 0) >= 2)

  const ranked = candidates.map((sheet, index) => {
    const matchedHeaders = (sheet.headers || []).filter(header => sourceHeaders.has(header)).length
    const score = matchedHeaders
      + (template.adapterId && sheet.adapterId === template.adapterId ? 1000 : 0)
      + (sheet.recommendedTemplateId === template.id ? 500 : 0)
    return { sheet, score, index }
  }).sort((left, right) => right.score - left.score || left.index - right.index)

  return ranked[0]?.sheet || null
}
