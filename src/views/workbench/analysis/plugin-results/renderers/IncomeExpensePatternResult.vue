<template>
  <div class="pattern-result" v-loading="loading">
    <PluginSummaryBar :items="summaryItems" />

    <div class="pattern-table-shell">
      <el-table
        :data="pagedRows"
        height="100%"
        border
        stripe
        empty-text="暂无收支规律结果"
      >
        <el-table-column label="对象 / 分组" min-width="360" fixed>
          <template #default="{ row }">
            <div class="pattern-main-cell">
              <div class="pattern-title-line">
                <span class="row-index">#{{ row.index || '-' }}</span>
                <strong :title="getPrimaryText(row)">{{ getPrimaryText(row) }}</strong>
              </div>
              <div class="pattern-sub-line" :title="getSecondaryText(row)">
                {{ getSecondaryText(row) }}
              </div>
              <div class="pattern-tags">
                <el-tag effect="light" size="small">{{ text(row.groupName || row.category, '未分类') }}</el-tag>
                <span>{{ text(row.month) }}</span>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="收支统计" min-width="260">
          <template #default="{ row }">
            <div class="pattern-money-cell">
              <span>
                <em>收入 {{ row.incomeCount || 0 }} 笔</em>
                <strong class="income-text">{{ formatMoney(row.incomeAmount) }}</strong>
              </span>
              <span>
                <em>支出 {{ row.expenseCount || 0 }} 笔</em>
                <strong class="expense-text">{{ formatMoney(row.expenseAmount) }}</strong>
              </span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="合计 / 占比" width="210">
          <template #default="{ row }">
            <div class="pattern-money-cell compact">
              <span>
                <em>合计</em>
                <strong>{{ formatMoney(row.totalAmount) }}</strong>
              </span>
              <span>
                <em>净额</em>
                <strong>{{ formatMoney(row.netAmount) }}</strong>
              </span>
              <small>占比 {{ formatRatio(row.amountRatio) }}</small>
            </div>
          </template>
        </el-table-column>

        <el-table-column
          v-if="hasBalance"
          label="余额区间"
          width="190"
        >
          <template #default="{ row }">
            <div class="pattern-money-cell compact">
              <span>
                <em>最低</em>
                <strong>{{ formatMoney(row.minBalance) }}</strong>
              </span>
              <span>
                <em>最高</em>
                <strong>{{ formatMoney(row.maxBalance) }}</strong>
              </span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="90" align="center" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="Array.isArray(row.rowIds) && row.rowIds.length"
              link
              type="primary"
              @click.stop="$emit('open-detail', row)"
            >
              明细
            </el-button>
            <span v-else>-</span>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <div class="pattern-footer">
      <el-pagination
        v-model:current-page="currentPage"
        v-model:page-size="pageSize"
        :page-sizes="[20, 50, 100, 200]"
        :total="rows.length"
        layout="total, sizes, prev, pager, next, jumper"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, toRef } from 'vue'
import { formatAmount } from '../../utils/analysisFormatters'
import PluginSummaryBar from '../components/PluginSummaryBar.vue'
import type { PluginSummaryItem } from '../components/PluginSummaryBar.vue'
import { usePagedResultRows } from '../composables/usePagedResultRows'

const props = withDefaults(defineProps<{
  plugin?: any
  rows?: any[]
  columns?: any[]
  loading?: boolean
  meta?: Record<string, any>
}>(), {
  plugin: null,
  rows: () => [],
  columns: () => [],
  loading: false,
  meta: () => ({}),
})

defineEmits<{
  'open-detail': [row: any]
}>()

const { currentPage, pageSize, pagedRows } = usePagedResultRows(toRef(props, 'rows'), 50)

const hasValue = (value: any) => value !== null && value !== undefined && value !== ''

const text = (value: any, fallback = '-') => {
  const valueText = String(value ?? '').trim()
  return valueText || fallback
}

const formatMoney = (value: any) => {
  if (!hasValue(value)) return '-'
  return formatAmount(value)
}

const formatRatio = (value: any) => {
  if (!hasValue(value)) return '-'
  const num = Number(value || 0)
  const ratio = Math.abs(num) <= 1 ? num * 100 : num
  return `${ratio.toFixed(1)}%`
}

const hasBalance = computed(() => {
  return props.rows.some(row => hasValue(row?.minBalance) || hasValue(row?.maxBalance))
})

const summaryStats = computed(() => {
  return props.rows.reduce((acc, row) => {
    acc.transactionCount += Number(row?.transactionCount || 0)
    acc.incomeAmount += Number(row?.incomeAmount || 0)
    acc.expenseAmount += Number(row?.expenseAmount || 0)
    acc.netAmount += Number(row?.netAmount || 0)
    return acc
  }, {
    transactionCount: 0,
    incomeAmount: 0,
    expenseAmount: 0,
    netAmount: 0,
  })
})

const summaryItems = computed<PluginSummaryItem[]>(() => [
  { label: '分组', value: props.rows.length, tone: 'strong' },
  { label: '交易笔数', value: summaryStats.value.transactionCount },
  { label: '收入', value: formatAmount(summaryStats.value.incomeAmount), tone: 'income' },
  { label: '支出', value: formatAmount(summaryStats.value.expenseAmount), tone: 'expense' },
  { label: '净额', value: formatAmount(summaryStats.value.netAmount) },
])

const getPrimaryText = (row: any) => {
  return text(row.subjectName || row.cardNumber || row.accountName, '未知对象')
}

const getSecondaryText = (row: any) => {
  const items = [
    row.cardNumber,
    row.accountName,
    row.bankName,
  ].map(item => text(item, '')).filter(Boolean)

  if (row.subjectName) return items.join(' / ') || '个人收支规律'
  return items.filter(item => item !== row.cardNumber).join(' / ') || '银行卡收支规律'
}
</script>
