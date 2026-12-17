import { getFieldLabel } from '@/utils/fields'
import { isHeaderToFieldTemplate } from '@/utils/templates/templateIds'

export interface TemplateMappingRow {
  source: string
  target: string
  description: string
}

export const countTemplateFields = (template: any) => {
  const mappings = template?.mappings || {}
  if (isHeaderToFieldTemplate(template)) {
    return new Set(Object.values(mappings)).size
  }

  return Object.keys(mappings).length
}

export const buildTemplateMappingRows = (template: any): TemplateMappingRow[] => {
  if (!template) return []

  const mappings = template.mappings || {}

  if (isHeaderToFieldTemplate(template)) {
    const grouped: Record<string, string[]> = {}
    Object.entries(mappings).forEach(([header, systemKey]) => {
      const key = String(systemKey)
      if (!grouped[key]) grouped[key] = []
      grouped[key].push(header)
    })

    return Object.entries(grouped).map(([systemKey, headers]) => {
      const description = getFieldLabel(template.dataType, systemKey)
      const primary = headers.find(header => header === description) || headers[0]
      const aliases = headers.filter(header => header !== primary)

      return {
        source: primary + (aliases.length > 0 ? ` (支持别名: ${aliases.join(', ')})` : ''),
        target: systemKey,
        description,
      }
    })
  }

  return Object.entries(mappings).map(([systemKey, headers]) => ({
    source: Array.isArray(headers) ? headers.join(', ') : String(headers),
    target: systemKey,
    description: getFieldLabel(template.dataType, systemKey),
  }))
}
