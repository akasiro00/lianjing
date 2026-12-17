import { getDataConfig } from '../fields'
import type { Template } from './types'

export const SYSTEM_BANK_FIELD_TEMPLATE_ID = 'sys_bank_default'

export function generateSystemTemplates(): Record<string, Template> {
  const bankConfig = getDataConfig().bank
  if (!bankConfig?.fields) return {}

  const mappings: Record<string, string> = {}
  bankConfig.fields.forEach((field: any) => {
    if (!field.label || !field.key) return

    mappings[field.label] = field.key
    if (Array.isArray(field.aliases)) {
      field.aliases.forEach((alias: string) => {
        if (alias) mappings[alias] = field.key
      })
    }
  })

  return {
    [SYSTEM_BANK_FIELD_TEMPLATE_ID]: {
      id: SYSTEM_BANK_FIELD_TEMPLATE_ID,
      name: '系统预设银行字段',
      dataType: 'bank',
      isSystem: true,
      source: 'system',
      mappings,
    },
  }
}
