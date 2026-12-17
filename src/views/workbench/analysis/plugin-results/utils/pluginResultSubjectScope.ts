export type PluginResultSubjectType = 'person' | 'company' | 'bankCard' | 'other'

export interface PluginResultSubject {
  key: string
  id: string | number
  type: PluginResultSubjectType
  name: string
  bankCards: string[]
}

export interface PluginResultSelection {
  subjects: PluginResultSubject[]
  bankCards: string[]
}

const PER_SUBJECT_QUERY_PLUGIN_IDS = new Set([
  'fund_analysis_report',
  'personal_income_expense_pattern',
  'bank_card_income_expense_pattern',
  'fund_transaction_network',
  'lending_interest_analysis',
])

const SUBJECT_TYPES = new Set<PluginResultSubjectType>(['person', 'company', 'bankCard', 'other'])

const normalizeCards = (value: unknown, selectedCards: Set<string>) => (
  Array.isArray(value)
    ? Array.from(new Set(value.map(card => String(card ?? '').trim()).filter(card => card && selectedCards.has(card))))
    : []
)

export const pluginUsesPerSubjectQuery = (pluginId: unknown) => (
  PER_SUBJECT_QUERY_PLUGIN_IDS.has(String(pluginId || ''))
)

export function buildPluginResultSelection(
  selectedSubjects: any[],
  selectedCardNumbers: any[],
): PluginResultSelection {
  const bankCards = Array.from(new Set(selectedCardNumbers.map(card => String(card ?? '').trim()).filter(Boolean)))
  const selectedCardSet = new Set(bankCards)
  const claimedCards = new Set<string>()
  const subjects = selectedSubjects
    .map((subject: any, index) => {
      const id = subject?.id ?? subject?.value ?? subject?.profile_id
      if (id === undefined || id === null || id === '') return null
      const type = SUBJECT_TYPES.has(subject?.type) ? subject.type as PluginResultSubjectType : 'other'
      const subjectCards = normalizeCards(subject?.bankCards, selectedCardSet)
      subjectCards.forEach(card => claimedCards.add(card))
      return {
        key: `${type}:${String(id)}`,
        id,
        type,
        name: String(subject?.name ?? subject?.label ?? `对象${index + 1}`),
        bankCards: subjectCards,
      }
    })
    .filter((subject): subject is PluginResultSubject => Boolean(subject))

  bankCards.forEach((card) => {
    if (claimedCards.has(card)) return
    subjects.push({ key: `bankCard:${card}`, id: card, type: 'bankCard', name: card, bankCards: [card] })
  })
  return { subjects, bankCards }
}

export function scopePluginResultSelection(
  pluginId: unknown,
  selection: PluginResultSelection,
  activeSubjectKey: string,
): PluginResultSelection {
  if (!pluginUsesPerSubjectQuery(pluginId)) return selection
  const subject = selection.subjects.find(item => item.key === activeSubjectKey) || selection.subjects[0]
  if (!subject) return { subjects: [], bankCards: selection.bankCards.slice(0, 1) }
  return {
    subjects: [subject],
    bankCards: subject.bankCards.slice(),
  }
}
