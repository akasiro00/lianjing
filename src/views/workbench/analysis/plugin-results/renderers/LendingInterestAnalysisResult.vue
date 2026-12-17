<template>
  <div class="lending-interest-result" v-loading="loading">
    <PluginSummaryBar :items="summaryItems" />

    <div class="lending-interest-table-shell">
      <el-table
        :data="pagedRows"
        height="100%"
        border
        stripe
        empty-text="暂无放贷吃息线索"
      >
        <el-table-column label="疑似借款关系" min-width="300" fixed>
          <template #default="{ row }">
            <div class="analysis-clue-main-cell">
              <div class="analysis-clue-title">
                <span class="row-index">#{{ row.index || '-' }}</span>
                <strong :title="text(row.borrowerName, '未知借款方')">{{ text(row.borrowerName, '未知借款方') }}</strong>
                <el-tag size="small" effect="light">{{ text(row.clueType || row.matchType, '匹配') }}</el-tag>
              </div>
              <div class="analysis-clue-tags">
                <el-tag
                  v-for="tag in splitTags(row.evidenceTags)"
                  :key="tag"
                  size="small"
                  effect="plain"
                >
                  {{ tag }}
                </el-tag>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="对象流向" min-width="260">
          <template #default="{ row }">
            <div class="analysis-clue-stack">
              <span><em>本金放出</em><strong :title="text(row.lenderNames)">{{ text(row.lenderNames) }}</strong></span>
              <span><em>回流接收</em><strong :title="text(row.repaymentReceiverNames)">{{ text(row.repaymentReceiverNames) }}</strong></span>
              <span><em>关联账户</em><strong :title="text(row.relatedAccounts)">{{ text(row.relatedAccounts) }}</strong></span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="本金 / 回款" width="250">
          <template #default="{ row }">
            <div class="analysis-money-cell">
              <span><em>本金 {{ row.principalCount || 0 }} 笔</em><strong>{{ formatMoney(row.principalAmount) }}</strong></span>
              <span><em>回款 {{ row.repaymentCount || 0 }} 笔</em><strong>{{ formatMoney(row.repaymentAmount) }}</strong></span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="收益测算" width="220">
          <template #default="{ row }">
            <div class="analysis-money-cell compact">
              <span><em>疑似利息</em><strong class="income-text">{{ formatMoney(row.suspectedInterest) }}</strong></span>
              <span><em>推算月息</em><strong>{{ text(row.monthlyRateText) }}</strong></span>
              <small>参考年化 {{ text(row.annualizedRateText) }}</small>
              <small v-if="text(row.periodicInterest, '') === '是'">{{ text(row.periodicInterestPattern) }}</small>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="资金周期" width="260">
          <template #default="{ row }">
            <div class="analysis-clue-stack">
              <span><em>首次本金</em><strong>{{ text(row.firstPrincipalTime) }}</strong></span>
              <span><em>末次回款</em><strong>{{ text(row.lastRepaymentTime) }}</strong></span>
              <small>{{ text(row.loanCycle || row.durationText) }}</small>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="路径与规则" min-width="320">
          <template #default="{ row }">
            <div class="analysis-clue-stack">
              <span><em>路径</em><strong :title="text(row.fundPath)">{{ text(row.fundPath) }}</strong></span>
              <span><em>规则</em><strong :title="text(row.hitRules)">{{ text(row.hitRules) }}</strong></span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="线索分" width="170" align="center">
          <template #default="{ row }">
            <div class="analysis-score-cell">
              <el-tag :type="scoreTagType(row.riskScore)" effect="light">
                {{ row.riskScore || 0 }}
              </el-tag>
              <small>{{ text(row.riskLevel, '') }}</small>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="明细" width="82" align="center" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="Array.isArray(row.rowIds) && row.rowIds.length"
              link
              type="primary"
              @click.stop="$emit('open-detail', row)"
            >
              查看
            </el-button>
            <span v-else>-</span>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <div class="analysis-result-footer">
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
import { formatAmount } from '../utils/pluginResultPresentation'

const props = withDefaults(defineProps<{
  plugin?: Record<string, any> | null
  rows?: Record<string, any>[]
  columns?: Record<string, any>[]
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
  'open-detail': [row: Record<string, any>]
}>()

const { currentPage, pageSize, pagedRows } = usePagedResultRows(toRef(props, 'rows'), 50)

const text = (value: any, fallback = '-') => {
  const valueText = String(value ?? '').trim()
  return valueText || fallback
}

const formatMoney = (value: any) => formatAmount(Number(value || 0))

const splitTags = (value: any) => text(value, '')
  .split(/[、,，\s]+/)
  .map(item => item.trim())
  .filter(Boolean)
  .slice(0, 6)

const scoreTagType = (score: any) => {
  const value = Number(score || 0)
  if (value >= 80) return 'danger'
  if (value >= 60) return 'warning'
  return 'info'
}

const summaryStats = computed(() => props.rows.reduce((acc, row) => {
  acc.principalAmount += Number(row?.principalAmount || 0)
  acc.repaymentAmount += Number(row?.repaymentAmount || 0)
  acc.suspectedInterest += Number(row?.suspectedInterest || 0)
  acc.highRiskCount += Number(row?.riskScore || 0) >= 80 ? 1 : 0
  return acc
}, {
  principalAmount: 0,
  repaymentAmount: 0,
  suspectedInterest: 0,
  highRiskCount: 0,
}))

const summaryItems = computed<PluginSummaryItem[]>(() => [
  { label: '线索组数', value: props.rows.length, tone: 'strong' },
  { label: '本金合计', value: formatAmount(summaryStats.value.principalAmount), tone: 'expense' },
  { label: '回款合计', value: formatAmount(summaryStats.value.repaymentAmount), tone: 'income' },
  { label: '疑似利息', value: formatAmount(summaryStats.value.suspectedInterest), tone: 'income' },
  { label: '高分线索', value: summaryStats.value.highRiskCount },
])
</script>
