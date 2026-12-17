export function normalizeStringArray(value: any): string[] {
  if (!value) return []

  if (Array.isArray(value)) {
    return value.map((item) => String(item || '').trim()).filter(Boolean)
  }

  if (typeof value === 'string') {
    const raw = value.trim()
    if (!raw) return []

    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return normalizeStringArray(parsed)
    } catch (error) {
      // Historical records may store account lists as comma or newline separated text.
    }

    return raw.split(/[,，\s]+/).map((item) => item.trim()).filter(Boolean)
  }

  if (typeof value === 'object') {
    return normalizeStringArray(Object.values(value).flat())
  }

  return []
}

export function uniqueValues(items: any[]): string[] {
  return Array.from(new Set(items.map((item) => String(item || '').trim()).filter(Boolean)))
}

export function normalizeToolKey(value: any): string {
  return String(value || '').replace(/[\s_-]+/g, '').toLowerCase()
}

export function getToolKey(plugin: any): string {
  if (plugin?.ui?.view) return plugin.ui.view
  if (plugin?.analysisView) return plugin.analysisView
  if (normalizeToolKey(plugin?.id) === normalizeToolKey('common_transaction_feature')) return 'common_transaction_feature'
  if (normalizeToolKey(plugin?.name) === normalizeToolKey('共同交易特征分析')) return 'common_transaction_feature'
  if (normalizeToolKey(plugin?.id) === normalizeToolKey('pending_statement')) return 'pending_statement'
  if (normalizeToolKey(plugin?.name) === normalizeToolKey('待调单分析')) return 'pending_statement'
  if (normalizeToolKey(plugin?.id) === normalizeToolKey('account_appear_disappear')) return 'account_appear_disappear'
  if (normalizeToolKey(plugin?.name) === normalizeToolKey('新增消失账号分析')) return 'account_appear_disappear'
  if (normalizeToolKey(plugin?.id) === normalizeToolKey('short_time_income_expense')) return 'short_time_income_expense'
  if (normalizeToolKey(plugin?.name) === normalizeToolKey('短时间收支分析')) return 'short_time_income_expense'
  if (normalizeToolKey(plugin?.id) === normalizeToolKey('mutual_transaction')) return 'mutual_transaction'
  if (normalizeToolKey(plugin?.name) === normalizeToolKey('相互交易分析')) return 'mutual_transaction'
  if (normalizeToolKey(plugin?.id) === normalizeToolKey('cash_withdrawal_relation')) return 'cash_withdrawal_relation'
  if (normalizeToolKey(plugin?.name) === normalizeToolKey('取现关联分析')) return 'cash_withdrawal_relation'
  return plugin?.id || plugin?.type || plugin?.pluginId || ''
}

export function formatAmount(value: any): string {
  const num = Number(value || 0)
  return num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function formatCompactList(value: any): string {
  const items = Array.isArray(value) ? value : []
  if (items.length <= 2) return items.join('、') || '-'
  return `${items.slice(0, 2).join('、')} 等 ${items.length} 项`
}

export function deriveGenericColumns(rows: any[]): Array<{ key: string; label: string; minWidth: number; align: string }> {
  const hiddenKeys = new Set(['rowIds', '_rowIds', 'rows', 'children'])
  const first = rows.find((row) => row && typeof row === 'object') || {}

  return Object.keys(first)
    .filter((key) => !hiddenKeys.has(key))
    .map((key) => ({
      key,
      label: key,
      minWidth: key.toLowerCase().includes('time') ? 170 : 130,
      align: /amount|count|score|ratio|次数|金额|比例|分/i.test(key) ? 'right' : 'center'
    }))
}

export function formatGenericCell(row: any, column: { key: string }): string {
  const value = row?.[column.key]
  if (Array.isArray(value)) return value.join('、') || '-'
  if (value === null || value === undefined || value === '') return '-'
  if (typeof value === 'number') {
    if (/amount|金额|total/i.test(column.key)) return formatAmount(value)
    if (/ratio|比例/i.test(column.key)) return value.toFixed(2)
  }
  return String(value)
}
