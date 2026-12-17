export type FieldMappingRow = {
  key: string
  value: string
}

export type FieldMappingSystemKeys = {
  iconMap: string[]
  fieldDict: string[]
}

export type FieldMappingConfig = {
  fieldDict?: Record<string, string>
  iconMap?: Record<string, string>
  systemKeys?: Partial<FieldMappingSystemKeys>
}
