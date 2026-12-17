export interface SchemaFieldOption {
  key: string
  label: string
}

export interface EntityExtractionRule {
  entityType: 'person' | 'company'
  required: string[]
  extra?: Record<string, string[]>
  [field: string]: any
}

export type EntityRuleMap = Record<string, EntityExtractionRule>

export interface StandardEntityField {
  key: string
  label: string
}
