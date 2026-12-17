<template>
  <el-dialog
    v-model="visibleModel"
    title="💸 交易明细"
    width="900px"
    append-to-body
    class="details-dialog"
  >
    <div class="money-flow-details-table">
      <VirtualDataTable
        :columns="columns"
        :data="data"
        :loading="loading"
        :total="data.length"
        :page-size="1000"
        :page-sizes="[100, 500, 1000]"
        :show-search="false"
        :show-selection="false"
        :show-index="true"
        :show-export="true"
        :export-options="{ clientSide: true, fileName: '资金流向交易明细', includeHiddenColumns: true }"
        table-name="bank"
        :mark-case-id="String(caseId)"
        @sort-change="$emit('sort-change', $event)"
      >
        <template #column="{ row, col }">
          <template v-if="col.key === 'amount'">
            <span :style="getAmountStyle(row)">
              {{ (row.amount || 0).toLocaleString() }}
            </span>
          </template>
          <template v-else>
            <div class="money-flow-cell-text" :title="row[col.key]">
              {{ row[col.key] }}
            </div>
          </template>
        </template>
      </VirtualDataTable>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { CSSProperties } from 'vue'
import type { ColumnDef } from '@/composables/useColumnResize'
import VirtualDataTable from '@/components/common/VirtualDataTable.vue'

const props = defineProps<{
  visible: boolean
  columns: ColumnDef[]
  data: any[]
  loading: boolean
  caseId: number
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  'sort-change': [payload: { prop: string; order: string }]
}>()

const visibleModel = computed({
  get: () => props.visible,
  set: value => emit('update:visible', value),
})

const incomeFlags = ['收入', '入', '贷', 'C']
const expenseFlags = ['支出', '出', '借', 'D']

const getAmountStyle = (row: any): CSSProperties => {
  const isIncome =
    (row.amount > 0 && !expenseFlags.includes(row.debit_credit_flag)) ||
    (row.amount < 0 && incomeFlags.includes(row.debit_credit_flag))

  return {
    color: isIncome ? '#67c23a' : '#f56c6c',
    fontWeight: 'bold',
  }
}
</script>
