<template>
  <div class="fund-report-result" v-loading="loading">
    <div
      v-for="section in sections"
      :key="section.name"
      class="report-section"
    >
      <div class="report-section-title">{{ section.name }}</div>
      <el-table
        :data="section.rows"
        border
        size="small"
      >
        <el-table-column prop="metric" label="指标/对象" min-width="180" show-overflow-tooltip />
        <el-table-column prop="subject" label="主体/账户" min-width="160" show-overflow-tooltip />
        <el-table-column prop="count" label="笔数/数量" width="100" align="right" />
        <el-table-column label="收入金额" width="130" align="right">
          <template #default="{ row }">{{ formatAmount(row.incomeAmount) }}</template>
        </el-table-column>
        <el-table-column label="支出金额" width="130" align="right">
          <template #default="{ row }">{{ formatAmount(row.expenseAmount) }}</template>
        </el-table-column>
        <el-table-column label="净额" width="130" align="right">
          <template #default="{ row }">{{ formatAmount(row.netAmount) }}</template>
        </el-table-column>
        <el-table-column prop="note" label="说明" min-width="220" show-overflow-tooltip />
        <el-table-column label="明细" width="80" align="center">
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
    <el-empty v-if="!loading && rows.length === 0" description="暂无分析结果" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { formatAmount } from '../utils/pluginResultPresentation'

type ResultRow = Record<string, any>

const props = withDefaults(defineProps<{
  plugin?: Record<string, any> | null
  rows?: ResultRow[]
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
  'open-detail': [row: ResultRow]
}>()

const sections = computed(() => {
  const map = new Map<string, ResultRow[]>()
  props.rows.forEach((row) => {
    const name = row.section || '其他'
    if (!map.has(name)) map.set(name, [])
    map.get(name)?.push(row)
  })

  return Array.from(map.entries()).map(([name, rows]) => ({ name, rows }))
})
</script>
