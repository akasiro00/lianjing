export interface SchemaFieldFormModel {
  key: string
  label: string
  type: string
  required: boolean
  unique: boolean
  primary: boolean
  sensitive: boolean
  aliases: string[]
}

export function cloneForIpc<T>(value: T): T {
  return JSON.parse(JSON.stringify(value))
}

export function normalizeSchemaFieldForm(field: Partial<SchemaFieldFormModel> = {}): SchemaFieldFormModel {
  return {
    key: field.key || '',
    label: field.label || '',
    type: field.type || 'string',
    required: Boolean(field.required),
    unique: Boolean(field.unique),
    primary: Boolean(field.primary),
    sensitive: Boolean(field.sensitive),
    aliases: Array.isArray(field.aliases) ? [...field.aliases] : []
  }
}

export function areSchemaFieldFormsEqual(
  left: Partial<SchemaFieldFormModel> = {},
  right: Partial<SchemaFieldFormModel> = {}
): boolean {
  const normalizedLeft = normalizeSchemaFieldForm(left)
  const normalizedRight = normalizeSchemaFieldForm(right)

  return normalizedLeft.key === normalizedRight.key
    && normalizedLeft.label === normalizedRight.label
    && normalizedLeft.type === normalizedRight.type
    && normalizedLeft.required === normalizedRight.required
    && normalizedLeft.unique === normalizedRight.unique
    && normalizedLeft.primary === normalizedRight.primary
    && normalizedLeft.sensitive === normalizedRight.sensitive
    && normalizedLeft.aliases.length === normalizedRight.aliases.length
    && normalizedLeft.aliases.every((alias, index) => alias === normalizedRight.aliases[index])
}

export function assignSchemaFieldFormIfChanged(
  target: SchemaFieldFormModel,
  source: Partial<SchemaFieldFormModel>
): boolean {
  const normalized = normalizeSchemaFieldForm(source)
  if (areSchemaFieldFormsEqual(target, normalized)) {
    return false
  }

  Object.assign(target, normalized)
  return true
}

export function toSchemaField(form: Partial<SchemaFieldFormModel>) {
  const field = normalizeSchemaFieldForm(form)
  return {
    key: field.key,
    label: field.label,
    type: field.type,
    required: field.required,
    unique: field.unique,
    primary: field.primary,
    sensitive: field.sensitive,
    aliases: field.aliases.length > 0 ? field.aliases : undefined
  }
}

export function buildNewSchemaTypeDefinition(form: { name: string; display_name: string; icon?: string }) {
  return {
    label: form.display_name,
    icon: form.icon || 'Document',
    table: form.name,
    fields: [],
    entityExtraction: {}
  }
}

export function buildSchemaTypeDefinition(table: any, overrides: Record<string, any> = {}) {
  return {
    label: overrides.label ?? table.display_name,
    icon: overrides.icon ?? table.icon,
    table: overrides.table ?? (table.table || table.name),
    fields: overrides.fields ?? (table.fields || []),
    entityExtraction: overrides.entityExtraction ?? (table.entityExtraction || {})
  }
}

export function mapDataConfigToSchemas(config: Record<string, any>) {
  return Object.entries(config || {}).map(([key, value]) => ({
    name: key,
    display_name: value.label,
    icon: value.icon,
    table: value.table,
    fields: value.fields || [],
    entityExtraction: value.entityExtraction || {},
    is_system: value.is_system || false
  }))
}

export function buildSchemaExportConfig(targets: any[]) {
  return targets.reduce<Record<string, any>>((config, table) => {
    config[table.name] = buildSchemaTypeDefinition(table)
    return config
  }, {})
}

export function buildSchemaDictionaryMarkdown(targets: any[], exportedAt: Date = new Date()) {
  let mdContent = `# 廉镜系统数据字典 (Data Dictionary)\n\n> 导出时间: ${exportedAt.toLocaleString()}\n\n`

  mdContent += '## 目录\n'
  targets.forEach((table) => {
    mdContent += `- [${table.display_name} (${table.name})](#${table.name})\n`
  })
  mdContent += '\n---\n\n'

  targets.forEach((table) => {
    mdContent += `<a id="${table.name}"></a>\n`
    mdContent += `## ${table.display_name} (${table.table || table.name})\n\n`
    mdContent += `> **数据表名 (Table)**: \`${table.table || table.name}\`\n\n`
    mdContent += '| 字段Key | 字段名 | 类型 | 说明 |\n'
    mdContent += '| :--- | :--- | :--- | :--- |\n'
    mdContent += '| id | ID | integer | 主键 |\n'
    mdContent += '| original_file_id | 来源文件ID | text | 关联 import_logs |\n'
    mdContent += '| row_index | 行号 | integer | 原始行号 |\n'

    ;(table.fields || []).forEach((field: any) => {
      const extra = []
      if (field.required) extra.push('必填')
      if (field.unique) extra.push('唯一')
      if (field.primary) extra.push('关键')

      const desc = extra.length > 0 ? `(${extra.join(', ')})` : ''
      mdContent += `| ${field.key} | ${field.label} | ${field.type} | ${desc} |\n`
    })
    mdContent += '\n'
  })

  return mdContent
}
