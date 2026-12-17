<template>
  <div class="collision-result" v-loading="loading">
    <PluginSummaryBar :items="summaryItems" />

    <div class="collision-table-shell">
      <el-table
        :data="pagedRows"
        height="100%"
        border
        stripe
        empty-text="暂无碰撞分析结果"
      >
        <el-table-column label="碰撞条件" min-width="320" fixed>
          <template #default="{ row }">
            <div class="collision-condition-cell">
              <div class="condition-main">
                <el-tag effect="light" size="small">{{ getCollisionType(row) }}</el-tag>
                <strong :title="getCollisionKey(row)">{{ getCollisionKey(row) }}</strong>
              </div>
              <div class="condition-sub">
                <span>#{{ row.index || '-' }}</span>
                <span>对象 {{ row.peopleCount || getPersonList(row).length || '-' }}</span>
                <span>卡 {{ row.cardCount || getCardList(row).length || '-' }}</span>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="涉及对象 / 卡号" min-width="360">
          <template #default="{ row }">
            <div class="collision-people-cell">
              <div class="people-line" :title="getPersonText(row)">
                {{ getPersonText(row) }}
              </div>
              <div class="card-line" :title="getCardText(row)">
                {{ getCardText(row) }}
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="交易统计" width="210">
          <template #default="{ row }">
            <div class="collision-metric-cell">
              <span><em>笔数</em><strong>{{ row.transactionCount || row.count || 0 }}</strong></span>
              <span><em>金额</em><strong>{{ formatAmount(row.totalAmount) }}</strong></span>
              <small>最大单笔 {{ formatAmount(row.maxAmount) }}</small>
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

    <div class="collision-footer">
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
  splitDisplayList,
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

const getPersonList = (row: any) => splitDisplayList(row.involvedPeople || row.participants)
const getCardList = (row: any) => splitDisplayList(row.cards || row.cardNumbers || row.card_number)

const summaryStats = computed(() => {
  const people = new Set<string>()
  return props.rows.reduce((acc, row) => {
    acc.transactionCount += Number(row?.transactionCount || row?.count || 0)
    acc.totalAmount += Number(row?.totalAmount || 0)
    getPersonList(row).forEach(item => people.add(item))
    acc.peopleCount = people.size
    return acc
  }, { transactionCount: 0, totalAmount: 0, peopleCount: 0 })
})

const summaryItems = computed<PluginSummaryItem[]>(() => [
  { label: '碰撞组', value: props.rows.length, tone: 'strong' },
  { label: '交易笔数', value: summaryStats.value.transactionCount },
  { label: '交易金额', value: formatAmount(summaryStats.value.totalAmount) },
  { label: '涉及对象', value: summaryStats.value.peopleCount },
])

const getCollisionType = (row: any) => formatDisplayText(row.collisionType || row.typeLabel, '同柜台')
const getCollisionKey = (row: any) => formatDisplayText(row.collisionKey || row.counterCode || row.outletName || row.condition)
const getPersonText = (row: any) => getPersonList(row).join('、') || '-'
const getCardText = (row: any) => getCardList(row).join('、') || '暂无卡号'
</script>
