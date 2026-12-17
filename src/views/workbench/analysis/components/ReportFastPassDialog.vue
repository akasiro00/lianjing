<template>
  <el-dialog
    :model-value="modelValue"
    title="快进快出 - 交易明细"
    width="900px"
    center
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="fast-pass-detail-body">
      <VirtualDataTable
        :data="sortedDetails"
        :columns="fastPassColumns"
        :show-search="true"
        :show-selection="false"
        :show-index="true"
        :enable-column-settings="true"
        show-export
        :export-options="exportOptions"
        :enable-marking="true"
        table-name="bank"
        :mark-case-id="activeCaseId"
        @sort-change="handleFastPassSort"
      >
        <template #column="{ row, col }">
          <span v-if="col.key === 'transaction_time'">
            {{ new Date(row.transaction_time).toLocaleString() }}
          </span>
          <span
            v-else-if="col.key === 'amount'"
            :class="['fast-pass-amount', Number(row.amount) > 0 ? 'income' : 'expense']"
          >
            {{ row.amount }}
          </span>
          <span v-else-if="col.key === 'debit_credit_flag'">
            <el-tag
              :type="row.debit_credit_flag === '贷' ? 'success' : (row.debit_credit_flag === '借' ? 'warning' : 'info')"
              size="small"
            >
              {{ row.debit_credit_flag }}
            </el-tag>
          </span>
          <span v-else>
            {{ row[col.key] }}
          </span>
        </template>
      </VirtualDataTable>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import VirtualDataTable from '@/components/common/VirtualDataTable.vue'
import { getFieldLabel } from '@/utils/fields'

const props = defineProps<{
  modelValue: boolean
  details: any[]
  exportOptions: Record<string, any>
  activeCaseId: any
}>()

defineEmits<{
  (event: 'update:modelValue', value: boolean): void
}>()

const fastPassColumns = [
  { key: 'transaction_time', label: getFieldLabel(null, 'transaction_time'), width: 180, sortable: true },
  { key: 'amount', label: getFieldLabel(null, 'amount'), width: 120, sortable: true },
  { key: 'debit_credit_flag', label: getFieldLabel(null, 'debit_credit_flag'), width: 80 },
  { key: 'card_number', label: getFieldLabel(null, 'card_number'), width: 180 },
  { key: 'account', label: getFieldLabel(null, 'account'), width: 180 },
  { key: 'opponent_name', label: getFieldLabel(null, 'opponent_name'), width: 150 },
  { key: 'opponent_card_number', label: getFieldLabel(null, 'opponent_card_number'), width: 180 },
  { key: 'opponent_account', label: getFieldLabel(null, 'opponent_account'), width: 180 },
  { key: 'summary', label: getFieldLabel(null, 'summary'), width: 200 },
  { key: 'transaction_type', label: getFieldLabel(null, 'transaction_type'), width: 100 }
]

const sortState = ref<{ prop?: string, order?: string }>({})

const sortedDetails = computed(() => {
  const { prop, order } = sortState.value
  if (!prop || !order) return props.details

  const isAsc = order === 'ascending'
  return [...props.details].sort((a, b) => {
    const valA = a[prop]
    const valB = b[prop]
    if (valA === valB) return 0

    const numA = Number(valA)
    const numB = Number(valB)
    if (!Number.isNaN(numA) && !Number.isNaN(numB) && valA !== '' && valB !== '') {
      return isAsc ? numA - numB : numB - numA
    }

    return isAsc
      ? String(valA || '').localeCompare(String(valB || ''))
      : String(valB || '').localeCompare(String(valA || ''))
  })
})

const handleFastPassSort = ({ prop, order }: { prop?: string, order?: string }) => {
  sortState.value = { prop, order }
}
</script>
