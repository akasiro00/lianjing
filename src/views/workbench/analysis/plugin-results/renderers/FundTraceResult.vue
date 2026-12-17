<template>
  <div class="fund-trace-result" v-loading="loading">
    <PluginSummaryBar :items="summaryItems" />

    <div class="trace-table-shell">
      <el-table
        :data="pagedRows"
        height="100%"
        border
        stripe
        empty-text="暂无资金溯源结果"
      >
        <el-table-column label="资金路径" min-width="420" fixed>
          <template #default="{ row }">
            <div class="trace-path-cell">
              <div class="trace-path-main">
                <span class="row-index">#{{ row.index || '-' }}</span>
                <span class="trace-route" :title="getRoute(row)">{{ getRoute(row) }}</span>
              </div>
              <div class="trace-path-sub">
                <span>{{ formatDisplayText(row.source, '未知来源') }}</span>
                <span>→</span>
                <span>{{ formatDisplayText(row.viaAccount, '未知中转账户') }}</span>
                <span>→</span>
                <span>{{ formatDisplayText(row.target, '未知去向') }}</span>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="金额 / 比例" width="220">
          <template #default="{ row }">
            <div class="trace-dual-cell">
              <span><em>流入</em><strong class="income-text">{{ formatAmount(row.inAmount) }}</strong></span>
              <span><em>流出</em><strong class="expense-text">{{ formatAmount(row.outAmount) }}</strong></span>
              <small>比例 {{ row.ratio ?? '-' }}</small>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="时间间隔" width="270">
          <template #default="{ row }">
            <div class="trace-dual-cell">
              <span><em>入</em><strong>{{ formatDisplayText(row.inTime) }}</strong></span>
              <span><em>出</em><strong>{{ formatDisplayText(row.outTime) }}</strong></span>
              <small>间隔 {{ row.timeGap || '-' }}</small>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="置信度" width="130" align="center">
          <template #default="{ row }">
            <div class="trace-risk-cell">
              <el-tag
                :type="Number(row.confidence || 0) >= 80 ? 'success' : 'warning'"
                effect="light"
                size="small"
              >
                {{ row.confidence ?? '-' }}
              </el-tag>
              <small>层级 {{ row.depth ?? '-' }}</small>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="90" align="center" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="hasDetailRows(row)"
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

    <div class="trace-footer">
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
import PluginSummaryBar from '../components/PluginSummaryBar.vue'
import type { PluginSummaryItem } from '../components/PluginSummaryBar.vue'
import { usePagedResultRows } from '../composables/usePagedResultRows'
import {
  formatAmount,
  formatDisplayText,
  hasDetailRows,
} from '../utils/pluginResultPresentation'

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

const summaryStats = computed(() => {
  const count = props.rows.length
  const stats = props.rows.reduce((acc, row) => {
    acc.inAmount += Number(row?.inAmount || 0)
    acc.outAmount += Number(row?.outAmount || 0)
    acc.confidence += Number(row?.confidence || 0)
    return acc
  }, { inAmount: 0, outAmount: 0, confidence: 0 })

  return {
    ...stats,
    avgConfidence: count > 0 ? Math.round(stats.confidence / count) : 0,
  }
})

const summaryItems = computed<PluginSummaryItem[]>(() => [
  { label: '路径', value: props.rows.length, tone: 'strong' },
  { label: '流入', value: formatAmount(summaryStats.value.inAmount), tone: 'income' },
  { label: '流出', value: formatAmount(summaryStats.value.outAmount), tone: 'expense' },
  { label: '平均置信度', value: summaryStats.value.avgConfidence },
])

const getRoute = (row: any) =>
  row.pathText || `${formatDisplayText(row.source)} -> ${formatDisplayText(row.viaAccount)} -> ${formatDisplayText(row.target)}`
</script>
