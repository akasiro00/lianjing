export type CaseStatusTagType = 'primary' | 'success' | 'warning' | 'danger' | 'info'

export const formatCaseDate = (dateStr?: string | null) => {
  if (!dateStr) return '-'

  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return '-'

  return date.toLocaleDateString()
}

export const getCaseStatusLabel = (status?: string | null) => status || '立案'

export const getCaseStatusType = (status?: string | null): CaseStatusTagType => {
  if (status === '留置') return 'danger'
  if (status === '初核') return 'warning'
  return 'info'
}
