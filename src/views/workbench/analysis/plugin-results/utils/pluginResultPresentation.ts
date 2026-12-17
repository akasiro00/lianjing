import { formatAmount, uniqueValues } from '../../utils/analysisFormatters'
import { buildPluginParamDefaults, type PluginParamFieldDef } from '../../utils/pluginParams'

export interface PluginHeaderStat {
  label: string
  amount: number
  count: number
}

export const getPluginResultViewLabel = (resultView: any) => {
  if (resultView?.type === 'builtin') return '专属结果页'
  if (resultView?.type === 'schema') return '声明式结果页'
  return '通用结果页'
}

export const createDefaultPluginParams = (paramDefs: PluginParamFieldDef[]) =>
  buildPluginParamDefaults(paramDefs)

export const buildPluginSubjectPayload = (subjects: any[]) => {
  return subjects.map(subject => ({
    id: subject.id,
    name: subject.name,
    idCard: subject.idCard,
    bankCards: Array.isArray(subject.bankCards) ? subject.bankCards.slice() : [],
  }))
}

export const buildPluginRunParams = (payload: {
  selectedCardNumbers: any[]
  selectedSubjectIds: any[]
  selectedSubjects: any[]
  pluginParams: Record<string, any>
}) => ({
  cardNumbers: uniqueValues(payload.selectedCardNumbers),
  subjectIds: uniqueValues(payload.selectedSubjectIds),
  subjects: buildPluginSubjectPayload(payload.selectedSubjects),
  ...payload.pluginParams,
})

export const buildLargeTransferHeaderStats = (pluginId: string | undefined, rows: any[]): PluginHeaderStat[] => {
  if (pluginId !== 'large_transfer_deposit_withdraw') return []

  const statsMap = new Map<string, PluginHeaderStat>()
  rows.forEach(row => {
    const label = row.typeLabel || '其他'
    if (!statsMap.has(label)) {
      statsMap.set(label, { label, amount: 0, count: 0 })
    }

    const item = statsMap.get(label)
    if (!item) return

    item.amount += Number(row.amount || 0)
    item.count += 1
  })

  return Array.from(statsMap.values()).sort((left, right) => right.amount - left.amount)
}

export const formatDisplayText = (value: any, fallback = '-') => {
  const valueText = String(value ?? '').trim()
  return valueText || fallback
}

export const formatPluginResultSummary = (summary: unknown): string => {
  if (typeof summary === 'string') return summary.trim()
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) return ''

  const values = summary as Record<string, unknown>
  const parts: string[] = []
  const matchedCount = values.matchedCount ?? values.count
  if (typeof matchedCount === 'number' && Number.isFinite(matchedCount)) {
    parts.push(`命中 ${matchedCount.toLocaleString('zh-CN')} 条`)
  }
  if (typeof values.totalAmount === 'number' && Number.isFinite(values.totalAmount)) {
    parts.push(`合计金额 ${formatAmount(values.totalAmount)}`)
  }
  if (parts.length > 0) return parts.join(' · ')

  const transactionCount = values.transactionCount ?? values.totalCount
  if (typeof transactionCount === 'number' && Number.isFinite(transactionCount)) {
    return `共 ${transactionCount.toLocaleString('zh-CN')} 条`
  }
  return '分析完成'
}

export const splitDisplayList = (value: any) => {
  if (Array.isArray(value)) {
    return value.map(item => String(item ?? '').trim()).filter(Boolean)
  }

  return String(value ?? '')
    .split(/[、,，\s]+/)
    .map(item => item.trim())
    .filter(Boolean)
}

export const hasDetailRows = (row: any) =>
  Array.isArray(row?.rowIds) && row.rowIds.length > 0

export { formatAmount }
