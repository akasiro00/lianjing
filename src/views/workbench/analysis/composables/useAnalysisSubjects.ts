import { computed, ref, unref } from 'vue'
import type { ComputedRef, Ref } from 'vue'

import { uniqueValues } from '../utils/analysisFormatters'
import {
  buildAnalysisSubjectNodes,
  filterAnalysisSubjectNodes,
  getBankEmptyMessage,
  getBankScopeText,
  type AnalysisSubjectNode,
} from '../utils/analysisSubjects'

type MaybeReadonlyRef<T> = Ref<T> | ComputedRef<T>

interface SubjectSelectionOptions {
  syncCards?: boolean
}

export function useAnalysisSubjects(
  allSubjects: MaybeReadonlyRef<any[]>,
  caseIdRef: MaybeReadonlyRef<any>
) {
  const selectedSubjectIds = ref<string[]>([])
  const expandedSubjectIds = ref<string[]>([])
  const selectedCardNumbers = ref<string[]>([])
  const subjectKeyword = ref('')

  const subjectNodes = computed<AnalysisSubjectNode[]>(() => {
    const subjects = Array.isArray(unref(allSubjects)) ? unref(allSubjects) : []
    return buildAnalysisSubjectNodes(subjects)
  })

  const filteredSubjectNodes = computed(() => {
    return filterAnalysisSubjectNodes(subjectNodes.value, subjectKeyword.value)
  })

  const selectedSubjectIdSet = computed(() => new Set(selectedSubjectIds.value.map((id) => String(id))))

  const selectedSubjectNodes = computed(() => {
    return subjectNodes.value.filter((node) => selectedSubjectIdSet.value.has(node.id))
  })

  const selectedCardNumberSet = computed(() => new Set(selectedCardNumbers.value.map((card) => String(card))))

  const selectedBankCards = computed(() => {
    if (selectedCardNumbers.value.length > 0) return uniqueValues(selectedCardNumbers.value)
    return uniqueValues(selectedSubjectNodes.value.flatMap((node) => node.bankCards))
  })

  const bankScopeText = computed(() => {
    return getBankScopeText({
      selectedCardCount: selectedCardNumbers.value.length,
      selectedSubjectCount: selectedSubjectNodes.value.length,
      selectedBankCardCount: selectedBankCards.value.length
    })
  })

  const bankEmptyMessage = computed(() => {
    return getBankEmptyMessage({
      hasCaseId: Boolean(unref(caseIdRef)),
      selectedSubjectCount: selectedSubjectIds.value.length,
      selectedBankCardCount: selectedBankCards.value.length
    })
  })

  const isSubjectSelected = (subjectId: any) => selectedSubjectIdSet.value.has(String(subjectId))
  const isSubjectExpanded = (subjectId: any) => expandedSubjectIds.value.includes(String(subjectId))
  const isBankCardSelected = (cardNumber: any) => selectedCardNumberSet.value.has(String(cardNumber))
  const getSubjectNode = (subjectId: any) => subjectNodes.value.find((node) => node.id === String(subjectId))

  const toggleSubjectExpand = (subjectId: any) => {
    const id = String(subjectId)
    if (isSubjectExpanded(id)) {
      expandedSubjectIds.value = expandedSubjectIds.value.filter((item) => item !== id)
    } else {
      expandedSubjectIds.value = [...expandedSubjectIds.value, id]
    }
  }

  const setSubjectSelection = (subjectId: any, shouldSelect: boolean, options: SubjectSelectionOptions = {}) => {
    const id = String(subjectId)
    const { syncCards = true } = options
    const subjectNode = getSubjectNode(id)
    const subjectCards = subjectNode?.bankCards || []

    if (shouldSelect) {
      selectedSubjectIds.value = uniqueValues([...selectedSubjectIds.value, id])
      if (syncCards && subjectCards.length > 0) {
        selectedCardNumbers.value = uniqueValues([...selectedCardNumbers.value, ...subjectCards])
      }
      return
    }

    selectedSubjectIds.value = selectedSubjectIds.value.filter((item) => String(item) !== id)
    if (subjectCards.length === 0) return

    const subjectCardSet = new Set(subjectCards)
    const remainingSelectedIds = new Set(selectedSubjectIds.value.map(String))
    const remainingCardSet = new Set(
      subjectNodes.value
        .filter((node) => remainingSelectedIds.has(node.id))
        .flatMap((node) => node.bankCards)
    )

    selectedCardNumbers.value = selectedCardNumbers.value.filter((card) => {
      return !subjectCardSet.has(card) || remainingCardSet.has(card)
    })
  }

  const toggleSubject = (subjectId: any, checked: boolean | undefined = undefined) => {
    const id = String(subjectId)
    const shouldSelect = checked === undefined ? !isSubjectSelected(id) : Boolean(checked)
    setSubjectSelection(id, shouldSelect, { syncCards: true })
  }

  const selectAllVisibleSubjects = () => {
    selectedSubjectIds.value = uniqueValues([
      ...selectedSubjectIds.value,
      ...filteredSubjectNodes.value.map((node) => node.id)
    ])
    selectedCardNumbers.value = uniqueValues([
      ...selectedCardNumbers.value,
      ...filteredSubjectNodes.value.flatMap((node) => node.bankCards)
    ])
  }

  const clearSelectedSubjects = () => {
    selectedSubjectIds.value = []
    selectedCardNumbers.value = []
  }

  const toggleBankCardSelection = (cardNumber: any, subjectId: any, checked: boolean | undefined = undefined) => {
    const card = String(cardNumber)

    if (!isSubjectSelected(subjectId)) {
      setSubjectSelection(subjectId, true, { syncCards: false })
    }

    const shouldSelect = checked === undefined ? !isBankCardSelected(card) : Boolean(checked)
    if (shouldSelect) {
      selectedCardNumbers.value = uniqueValues([...selectedCardNumbers.value, card])
    } else {
      selectedCardNumbers.value = selectedCardNumbers.value.filter((item) => String(item) !== card)
    }
  }

  const clearSelectedBankCards = () => {
    selectedCardNumbers.value = []
  }

  return {
    selectedSubjectIds,
    selectedCardNumbers,
    subjectKeyword,
    subjectNodes,
    filteredSubjectNodes,
    selectedSubjectNodes,
    selectedBankCards,
    bankScopeText,
    bankEmptyMessage,
    isSubjectSelected,
    isSubjectExpanded,
    isBankCardSelected,
    toggleSubjectExpand,
    toggleSubject,
    selectAllVisibleSubjects,
    clearSelectedSubjects,
    toggleBankCardSelection,
    clearSelectedBankCards
  }
}
