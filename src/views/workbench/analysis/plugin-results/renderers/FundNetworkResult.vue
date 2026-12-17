<template>
  <div class="fund-network-result" v-loading="loading">
    <PluginSummaryBar :items="summaryItems" />

    <div class="network-table-shell">
      <el-table
        :data="pagedRows"
        height="100%"
        border
        stripe
        empty-text="暂无资金交易网络结果"
      >
        <el-table-column label="资金关系" min-width="430" fixed>
          <template #default="{ row }">
            <div class="network-relation-cell">
              <div class="relation-main">
                <span class="row-index">#{{ row.index || '-' }}</span>
                <strong :title="getRelationText(row)">{{ getRelationText(row) }}</strong>
              </div>
              <div class="relation-sub">
                <span :title="text(row.source, '未知本方节点')">{{ text(row.source, '未知本方节点') }}</span>
                <em>→</em>
                <span :title="text(row.target, '未知对方节点')">{{ text(row.target, '未知对方节点') }}</span>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="交易统计" width="210">
          <template #default="{ row }">
            <div class="network-metric-cell">
              <span>
                <em>次数</em>
                <strong>{{ row.count || row.transactionCount || 0 }}</strong>
              </span>
              <span>
                <em>合计</em>
                <strong>{{ formatAmount(row.totalAmount) }}</strong>
              </span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="流入 / 流出" width="230">
          <template #default="{ row }">
            <div class="network-metric-cell">
              <span>
                <em>流入</em>
                <strong class="income-text">{{ formatAmount(row.inAmount) }}</strong>
              </span>
              <span>
                <em>流出</em>
                <strong class="expense-text">{{ formatAmount(row.outAmount) }}</strong>
              </span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="强度" min-width="170">
          <template #default="{ row }">
            <div class="network-strength-cell">
              <div class="strength-track">
                <span :style="{ width: `${getStrengthWidth(row)}%` }" />
              </div>
              <small>{{ getStrengthLabel(row) }}</small>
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

    <div class="network-footer">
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

const text = (value: any, fallback = '-') => {
  const valueText = String(value ?? '').trim()
  return valueText || fallback
}

const maxTotalAmount = computed(() => {
  return Math.max(...props.rows.map(row => Number(row?.totalAmount || 0)), 1)
})

const summaryStats = computed(() => {
  const nodes = new Set<string>()
  const stats = props.rows.reduce((acc, row) => {
    const source = text(row?.source, '')
    const target = text(row?.target, '')
    if (source) nodes.add(source)
    if (target) nodes.add(target)
    acc.count += Number(row?.count || row?.transactionCount || 0)
    acc.inAmount += Number(row?.inAmount || 0)
    acc.outAmount += Number(row?.outAmount || 0)
    acc.totalAmount += Number(row?.totalAmount || 0)
    return acc
  }, {
    count: 0,
    inAmount: 0,
    outAmount: 0,
    totalAmount: 0,
  })

  return {
    ...stats,
    nodeCount: nodes.size,
  }
})

const summaryItems = computed<PluginSummaryItem[]>(() => [
  { label: '关系', value: props.rows.length, tone: 'strong' },
  { label: '节点', value: summaryStats.value.nodeCount },
  { label: '交易次数', value: summaryStats.value.count },
  { label: '流入', value: formatAmount(summaryStats.value.inAmount), tone: 'income' },
  { label: '流出', value: formatAmount(summaryStats.value.outAmount), tone: 'expense' },
  { label: '合计金额', value: formatAmount(summaryStats.value.totalAmount) },
])

const getRelationText = (row: any) => {
  return `${text(row.source, '未知本方节点')} -> ${text(row.target, '未知对方节点')}`
}

const getStrengthWidth = (row: any) => {
  const total = Number(row?.totalAmount || 0)
  return Math.max(8, Math.round((total / maxTotalAmount.value) * 100))
}

const getStrengthLabel = (row: any) => {
  const count = Number(row?.count || row?.transactionCount || 0)
  return `${count} 次 / ${formatAmount(row?.totalAmount)}`
}
</script>
