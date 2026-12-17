import { normalizeStringArray, uniqueValues } from './analysisFormatters'

export interface AnalysisSubjectNode {
  id: string
  name: string
  idCard: string
  type: string
  bankCards: string[]
  raw: any
  searchText: string
}

interface BankScopeTextOptions {
  selectedCardCount: number
  selectedSubjectCount: number
  selectedBankCardCount: number
}

interface BankEmptyMessageOptions {
  hasCaseId: boolean
  selectedSubjectCount: number
  selectedBankCardCount: number
}

export function getBankCards(subject: any): string[] {
  const bankAccounts = subject?.accounts?.bank
    ?? subject?.accounts
    ?? subject?.raw?.accounts
    ?? subject?.raw?.bank_accounts
    ?? []

  return uniqueValues(normalizeStringArray(bankAccounts))
}

export function toAnalysisSubjectNode(subject: any): AnalysisSubjectNode {
  const id = String(subject.id)
  const name = subject.name || subject.raw?.name || '未命名对象'
  const idCard = subject.idCard || subject.id_card || subject.raw?.id_card || ''
  const bankCards = getBankCards(subject)

  return {
    id,
    name,
    idCard,
    type: subject.type || subject.raw?.entity_type || 'person',
    bankCards,
    raw: subject,
    searchText: `${name} ${idCard} ${bankCards.join(' ')}`,
  }
}

export function buildAnalysisSubjectNodes(subjects: any[]): AnalysisSubjectNode[] {
  return subjects.map(toAnalysisSubjectNode)
}

export function filterAnalysisSubjectNodes(
  nodes: AnalysisSubjectNode[],
  keyword: string,
): AnalysisSubjectNode[] {
  const normalizedKeyword = keyword.trim().toLowerCase()
  if (!normalizedKeyword) return nodes

  return nodes.filter((node) => node.searchText.toLowerCase().includes(normalizedKeyword))
}

export function getBankScopeText({
  selectedCardCount,
  selectedSubjectCount,
  selectedBankCardCount,
}: BankScopeTextOptions) {
  if (selectedCardCount > 0) return `当前查看 ${selectedCardCount} 张银行卡信息`
  if (selectedSubjectCount === 0) return '请先在中间对象列表选择一个或多个对象'
  return `已选择 ${selectedSubjectCount} 个对象，共 ${selectedBankCardCount} 张银行卡`
}

export function getBankEmptyMessage({
  hasCaseId,
  selectedSubjectCount,
  selectedBankCardCount,
}: BankEmptyMessageOptions) {
  if (!hasCaseId) return '当前缺少案件上下文，无法查询银行卡信息'
  if (selectedSubjectCount === 0) return '请先在中间对象列表选择一个或多个对象'
  if (selectedBankCardCount === 0) return '所选对象暂无银行卡'
  return '暂无匹配的银行卡信息'
}
