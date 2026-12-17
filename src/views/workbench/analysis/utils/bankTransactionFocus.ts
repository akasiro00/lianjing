export interface FocusRowItem {
  label: string
  value: string
}

export function buildFocusRowItems(row: Record<string, any> | null): FocusRowItem[] {
  if (!row) return []

  return [
    { label: '时间', value: formatDisplayTime(firstText(row, ['transaction_time', 'trade_time', 'trans_date', 'date'])) },
    { label: '金额', value: formatAmount(firstText(row, ['amount', 'transaction_amount'])) },
    { label: '本方户名', value: firstText(row, ['account_name']) || '-' },
    { label: '卡号', value: firstText(row, ['card_number', 'account']) || '-' },
    { label: '开户行', value: firstText(row, ['bank_name']) || '-' },
    { label: '对方', value: firstText(row, ['opponent_name', 'opponent_account', 'opponent_card_number']) || '-' },
    { label: '摘要', value: firstText(row, ['summary', 'remark']) || '-' },
  ].filter(item => item.value !== '-')
}

function formatAmount(value: any) {
  const text = String(value ?? '').replace(/,/g, '').trim()
  if (!text) return '-'

  const num = Number(text)
  if (!Number.isFinite(num)) return text

  return num.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatDisplayTime(value: any) {
  const text = String(value ?? '').trim()
  if (!text) return '-'

  const parsed = new Date(text)
  if (!Number.isNaN(parsed.getTime()) && /T|\d{4}-\d{2}-\d{2}/.test(text)) {
    return parsed.toLocaleString('zh-CN', { hour12: false })
  }

  return text
}

function firstText(row: Record<string, any>, fields: string[]) {
  for (const field of fields) {
    const value = String(row[field] ?? '').trim()
    if (value) return value
  }
  return ''
}
