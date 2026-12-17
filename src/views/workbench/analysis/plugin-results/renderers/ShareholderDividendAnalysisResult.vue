<template>
  <div class="shareholder-dividend-result" v-loading="loading">
    <PluginSummaryBar :items="summaryItems" />

    <div class="shareholder-dividend-table-shell">
      <el-table
        :data="pagedRows"
        height="100%"
        border
        stripe
        empty-text="暂无股东分红/利益分配批次"
      >
        <el-table-column label="疑似分红批次" min-width="320" fixed>
          <template #default="{ row }">
            <div class="analysis-clue-main-cell">
              <div class="analysis-clue-title">
                <span class="row-index">#{{ row.index || '-' }}</span>
                <strong :title="text(row.fundCarrier || row.sourceNames, '未知付款方')">{{ text(row.fundCarrier || row.sourceNames, '未知付款方') }}</strong>
                <el-tag size="small" effect="light">{{ text(row.clueType || row.batchType, '批次') }}</el-tag>
              </div>
              <div class="analysis-clue-sub">
                {{ text(row.relatedCompany, '来源未识别') }} · {{ text(row.batchDateRange) }}
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="收款人" min-width="320">
          <template #default="{ row }">
            <div class="analysis-clue-stack">
              <span><em>全部收款人</em><strong :title="text(row.recipientNames)">{{ text(row.recipientNames) }}</strong></span>
              <span><em>命中已选</em><strong :title="text(row.selectedRecipientNames)">{{ text(row.selectedRecipientNames) }}</strong></span>
              <span><em>承载角色</em><strong :title="text(row.fundCarrierRole)">{{ text(row.fundCarrierRole) }}</strong></span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="分配统计" width="250">
          <template #default="{ row }">
            <div class="analysis-money-cell">
              <span><em>{{ row.recipientCount || 0 }} 人 / {{ row.transactionCount || 0 }} 笔</em><strong>{{ formatMoney(row.totalAmount) }}</strong></span>
              <span><em>金额模式</em><strong>{{ text(row.amountPattern) }}</strong></span>
              <span><em>疑似比例</em><strong :title="text(row.suspectedDistributionRatio)">{{ text(row.suspectedDistributionRatio) }}</strong></span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="研判线索" min-width="260">
          <template #default="{ row }">
            <div class="analysis-clue-tags">
              <el-tag size="small" effect="plain">历史 {{ row.historicalBatchCount || 1 }} 批</el-tag>
              <el-tag
                v-if="hasMeaningfulText(row.disguiseKeywords)"
                type="warning"
                size="small"
                effect="plain"
              >
                伪装摘要：{{ text(row.disguiseKeywords) }}
              </el-tag>
              <el-tag
                v-if="Number(row.cashClueCount || 0) > 0"
                type="danger"
                size="small"
                effect="plain"
              >
                取现 {{ row.cashClueCount }} 笔 / {{ formatMoney(row.cashClueAmount) }}
              </el-tag>
              <el-tag size="small" effect="plain">{{ text(row.fundSource, '资金来源待核查') }}</el-tag>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="路径与规则" min-width="340">
          <template #default="{ row }">
            <div class="analysis-clue-stack">
              <span><em>路径</em><strong :title="text(row.fundPath)">{{ text(row.fundPath) }}</strong></span>
              <span><em>规则</em><strong :title="text(row.hitRules)">{{ text(row.hitRules) }}</strong></span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="置信度" width="170" align="center">
          <template #default="{ row }">
            <div class="analysis-score-cell">
              <el-tag :type="confidenceTagType(row.confidenceLevel)" effect="light">
                {{ text(row.confidenceLevel) }}
              </el-tag>
              <small>{{ row.clueScore || 0 }} 分 · {{ text(row.riskLevel, '') }}</small>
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

const hasMeaningfulText = (value: any) => {
  const valueText = String(value ?? '').trim()
  return Boolean(valueText && valueText !== '-')
}

const confidenceTagType = (level: any) => {
  if (level === '高') return 'danger'
  if (level === '中') return 'warning'
  return 'info'
}

const uniqueRecipients = computed(() => {
  const names = new Set<string>()
  props.rows.forEach(row => {
    String(row?.recipientNames || '')
      .split(/[、,，\s]+/)
      .map(item => item.trim())
      .filter(Boolean)
      .forEach(item => names.add(item))
  })
  return names.size
})

const summaryStats = computed(() => props.rows.reduce((acc, row) => {
  acc.totalAmount += Number(row?.totalAmount || 0)
  acc.highConfidenceCount += row?.confidenceLevel === '高' ? 1 : 0
  acc.cashClueAmount += Number(row?.cashClueAmount || 0)
  acc.cashClueCount += Number(row?.cashClueCount || 0)
  return acc
}, {
  totalAmount: 0,
  highConfidenceCount: 0,
  cashClueAmount: 0,
  cashClueCount: 0,
}))

const summaryItems = computed<PluginSummaryItem[]>(() => [
  { label: '批次数', value: props.rows.length, tone: 'strong' },
  { label: '批次金额', value: formatAmount(summaryStats.value.totalAmount), tone: 'income' },
  { label: '涉及收款人', value: uniqueRecipients.value },
  { label: '高置信批次', value: summaryStats.value.highConfidenceCount },
  { label: '取现线索', value: `${summaryStats.value.cashClueCount} 笔` },
])
</script>
