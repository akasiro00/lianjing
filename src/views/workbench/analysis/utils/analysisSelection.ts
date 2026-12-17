import { uniqueValues } from './analysisFormatters'
import type { AnalysisSubjectNode } from './analysisSubjects'
import { buildPluginParamDefaults } from './pluginParams'

export type { AnalysisSubjectNode } from './analysisSubjects'

export interface CommonFeatureOptions {
  dimension: string
  field: string
  minDegree?: number | string
}

export interface SelectedSubjectLookup {
  selectedSubjects: AnalysisSubjectNode[]
  cardOwnerMap: Map<string, AnalysisSubjectNode>
  nameOwnerMap: Map<string, AnalysisSubjectNode>
}

export function createDefaultPluginParams(plugin: any): Record<string, any> {
  return buildPluginParamDefaults(plugin?.params || [])
}

export function buildSelectedCardOwnerMap(
  selectedSubjects: AnalysisSubjectNode[],
  selectedCards: string[]
): Map<string, AnalysisSubjectNode> {
  const selectedCardSet = new Set(selectedCards)
  const ownerMap = new Map<string, AnalysisSubjectNode>()

  selectedSubjects.forEach((subject) => {
    subject.bankCards.forEach((card) => {
      if (selectedCardSet.has(card) && !ownerMap.has(card)) {
        ownerMap.set(card, subject)
      }
    })
  })

  return ownerMap
}

export function buildSelectedSubjectLookup(
  selectedSubjects: AnalysisSubjectNode[],
  selectedCards: string[]
): SelectedSubjectLookup {
  const selectedCardSet = new Set(selectedCards)
  const scopedSubjects = selectedSubjects
    .map((subject) => ({
      ...subject,
      bankCards: subject.bankCards.filter((card) => selectedCardSet.has(card))
    }))
    .filter((subject) => subject.bankCards.length > 0)

  const cardOwnerMap = new Map<string, AnalysisSubjectNode>()
  const nameOwnerMap = new Map<string, AnalysisSubjectNode>()

  scopedSubjects.forEach((subject) => {
    const normalizedName = String(subject.name || '').trim()
    if (normalizedName && !nameOwnerMap.has(normalizedName)) {
      nameOwnerMap.set(normalizedName, subject)
    }

    subject.bankCards.forEach((card) => {
      const normalizedCard = String(card || '').trim()
      if (normalizedCard && !cardOwnerMap.has(normalizedCard)) {
        cardOwnerMap.set(normalizedCard, subject)
      }
    })
  })

  return {
    selectedSubjects: scopedSubjects,
    cardOwnerMap,
    nameOwnerMap
  }
}

export function serializeSelectedSubjects(selectedSubjects: AnalysisSubjectNode[]) {
  return selectedSubjects.map((subject) => ({
    id: subject.id,
    name: subject.name,
    idCard: subject.idCard,
    bankCards: subject.bankCards.slice()
  }))
}

export function buildCommonTransactionFeatureRows(
  rows: any[],
  ownerMap: Map<string, AnalysisSubjectNode>,
  options: CommonFeatureOptions
) {
  const featureGroups = new Map<string, {
    commonValue: string
    subjectIds: Set<string | number>
    cardRows: Map<string, any>
  }>()

  rows.forEach((tx) => {
    const card = String(tx?.[options.dimension] || '').trim()
    const owner = ownerMap.get(card)
    const commonValue = String(tx?.[options.field] || '').trim()
    if (!owner || !commonValue) return

    if (!featureGroups.has(commonValue)) {
      featureGroups.set(commonValue, {
        commonValue,
        subjectIds: new Set(),
        cardRows: new Map()
      })
    }

    const group = featureGroups.get(commonValue)
    if (!group) return

    group.subjectIds.add(owner.id)

    const rowKey = `${owner.id}|${card}`
    if (!group.cardRows.has(rowKey)) {
      group.cardRows.set(rowKey, {
        subjectId: owner.id,
        subjectName: owner.name,
        cardNumber: card,
        commonValue,
        transactionCount: 0,
        totalAmount: 0,
        rowIds: []
      })
    }

    const item = group.cardRows.get(rowKey)
    item.transactionCount += 1
    item.totalAmount += Number(tx?.amount || 0)
    item.rowIds = uniqueValues([...item.rowIds, tx?.id])
  })

  const minDegree = Math.max(2, Number(options.minDegree || 2))
  let groupIndex = 1
  const resultRows: any[] = []

  Array.from(featureGroups.values())
    .filter((group) => group.subjectIds.size >= minDegree)
    .sort((a, b) => b.subjectIds.size - a.subjectIds.size || String(a.commonValue).localeCompare(String(b.commonValue)))
    .forEach((group) => {
      Array.from(group.cardRows.values())
        .sort((a, b) => b.transactionCount - a.transactionCount || b.totalAmount - a.totalAmount)
        .forEach((item, itemIndex, groupRows) => {
          resultRows.push({
            ...item,
            groupIndex,
            relationDegree: group.subjectIds.size,
            groupRowspan: itemIndex === 0 ? groupRows.length : 0
          })
        })
      groupIndex += 1
    })

  return resultRows
}
