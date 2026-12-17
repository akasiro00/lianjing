const USER_TEMPLATE_PREFIX = 'user_tpl_'
const SYSTEM_TEMPLATE_PREFIX = 'sys_'

export function userTplId(dbId: number) {
  return `${USER_TEMPLATE_PREFIX}${dbId}`
}

export function isSystemTemplateId(id: string) {
  return id.startsWith(SYSTEM_TEMPLATE_PREFIX)
}

/**
 * 区分内存生成的 `sys_*` 通用系统模板（mappings 为 `Excel表头 -> 系统字段`）
 * 与数据库存储的系统模板（mappings 为 `系统字段 -> Excel表头`）
 */
export function isHeaderToFieldTemplate(
  template: { id?: string; isSystem?: boolean } | null | undefined,
): boolean {
  return Boolean(template?.isSystem && template?.id && isSystemTemplateId(template.id))
}

export function parseUserTemplateDbId(id: string) {
  if (!id.startsWith(USER_TEMPLATE_PREFIX)) return null

  const rawId = id.slice(USER_TEMPLATE_PREFIX.length)
  if (!/^\d+$/.test(rawId)) return null

  const dbId = Number.parseInt(rawId, 10)
  return Number.isNaN(dbId) ? null : dbId
}
