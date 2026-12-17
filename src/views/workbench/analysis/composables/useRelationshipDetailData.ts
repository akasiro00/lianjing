import { computed, ref, type ComputedRef } from 'vue'

import { logger } from '@/utils/logger'
import { getFieldLabel } from '@/utils/fields'

type DataType = 'call' | 'bank'

interface UseRelationshipDetailDataOptions {
  identity: ComputedRef<string>
  caseId: ComputedRef<string | number | undefined>
}

const getOrderDir = (order: string) => {
  if (order === 'ascending') return 'asc'
  if (order === 'descending') return 'desc'
  return undefined
}

const isPhoneIdentity = (identity: string) => /^[\d+\-\s]+$/.test(identity)

const createPagedRelationData = (
  options: UseRelationshipDetailDataOptions,
  dataType: DataType,
  buildFilters: () => Record<string, any>
) => {
  const data = ref<any[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(50)
  const loading = ref(false)
  const sortProp = ref('')
  const sortOrder = ref('')

  const exportOptions = computed(() => ({
    caseId: options.caseId.value,
    dataType,
    filters: buildFilters()
  }))

  const fetchData = async () => {
    if (!options.identity.value) return

    loading.value = true
    try {
      const res = await window.electronAPI.data.get({
        caseId: options.caseId.value,
        dataType,
        page: page.value,
        pageSize: pageSize.value,
        filters: buildFilters(),
        orderBy: sortProp.value,
        orderDir: getOrderDir(sortOrder.value)
      })

      if (res && res.data) {
        data.value = res.data
        total.value = Number(res.total || 0)
      }
    } catch (error) {
      logger.error('[RelationshipDetail] Failed to fetch relation data:', error)
    } finally {
      loading.value = false
    }
  }

  const handleSortChange = ({ prop, order }: { prop?: string; order?: string }) => {
    sortProp.value = prop || ''
    sortOrder.value = order || ''
    page.value = 1
    fetchData()
  }

  return {
    data,
    total,
    page,
    pageSize,
    loading,
    exportOptions,
    fetchData,
    handleSortChange
  }
}

export const relationshipCallColumns = [
  { key: 'phone', label: getFieldLabel('call', 'phone'), minWidth: 120 },
  { key: 'opponent_name', label: getFieldLabel('call', 'opponent_name'), minWidth: 120 },
  { key: 'other_number', label: getFieldLabel('call', 'other_number'), minWidth: 120 },
  { key: 'call_time', label: getFieldLabel('call', 'call_time'), minWidth: 160, sortable: true },
  { key: 'duration', label: getFieldLabel('call', 'duration'), minWidth: 100 },
  { key: 'call_type', label: getFieldLabel('call', 'call_type'), minWidth: 100 },
  { key: 'location', label: getFieldLabel('call', 'location'), minWidth: 150 }
]

export const relationshipBankColumns = [
  { key: 'account_name', label: getFieldLabel('bank', 'account_name'), minWidth: 120 },
  { key: 'card_number', label: getFieldLabel('bank', 'card_number'), minWidth: 180 },
  { key: 'transaction_time', label: getFieldLabel('bank', 'transaction_time'), minWidth: 160, sortable: true },
  { key: 'amount', label: getFieldLabel('bank', 'amount'), minWidth: 120, sortable: true },
  { key: 'opponent_name', label: getFieldLabel('bank', 'opponent_name'), minWidth: 120 },
  { key: 'opponent_account', label: getFieldLabel('bank', 'opponent_account'), minWidth: 180 },
  { key: 'debit_credit_flag', label: getFieldLabel('bank', 'debit_credit_flag'), minWidth: 80 },
  { key: 'summary', label: getFieldLabel('bank', 'summary'), minWidth: 150 }
]

export function useRelationshipDetailData(options: UseRelationshipDetailDataOptions) {
  const call = createPagedRelationData(options, 'call', () => {
    const filterKey = isPhoneIdentity(options.identity.value) ? 'other_number' : 'opponent_name'
    return { [filterKey]: options.identity.value }
  })

  const bank = createPagedRelationData(options, 'bank', () => ({
    opponent_name: options.identity.value
  }))

  const refreshAll = () => {
    call.page.value = 1
    bank.page.value = 1
    call.fetchData()
    bank.fetchData()
  }

  return {
    call,
    bank,
    refreshAll
  }
}
