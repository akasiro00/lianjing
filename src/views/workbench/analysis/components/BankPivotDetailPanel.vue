<template>
  <section v-show="visible" class="pivot-detail-section">
    <div class="section-toolbar">
      <div class="compact-section-info">
        <span class="section-title">具体流水</span>
        <span v-if="detailTitle" class="section-meta">{{ detailTitle }}</span>
      </div>
      <div class="section-actions">
        <el-button
          v-if="displayMode === 'split'"
          :icon="ArrowDown"
          size="small"
          title="向下折叠具体流水，只显示透视表"
          @click="$emit('update:displayMode', 'pivot')"
        >
          折叠明细表
        </el-button>
        <el-button
          v-else-if="displayMode === 'detail'"
          :icon="ArrowUp"
          size="small"
          title="向上展开透视表，恢复上下分屏"
          @click="$emit('update:displayMode', 'split')"
        >
          展开透视
        </el-button>
        <el-button
          type="success"
          size="small"
          :icon="DataAnalysis"
          :disabled="rows.length === 0"
          @click="$emit('open-nested-pivot')"
        >
          统计面板
        </el-button>
      </div>
    </div>

    <BankPivotDetailTable
      :rows="rows"
      :total="total"
      :current-page="currentPage"
      :columns="columns"
      :page-size="pageSize"
      :loading="loading"
      :export-options="exportOptions"
      :case-id="caseId"
      :selected-count="selectedCount"
      @selection-change="$emit('selection-change', $event)"
      @update:current-page="$emit('update:currentPage', $event)"
      @update:page-size="$emit('update:pageSize', $event)"
      @search="$emit('search', $event)"
      @sort-change="$emit('sort-change', $event)"
      @favorite-selected="$emit('favorite-selected')"
    />
  </section>
</template>

<script setup lang="ts">
import {
  ArrowDown,
  ArrowUp,
  DataAnalysis
} from '@element-plus/icons-vue'
import BankPivotDetailTable from './BankPivotDetailTable.vue'
import type { PanelDisplayMode } from '../utils/bankPivotConfig'
import type { TransactionRow } from '../utils/bankPivotUtils'

defineProps<{
  visible: boolean
  displayMode: PanelDisplayMode
  detailTitle: string
  rows: TransactionRow[]
  total: number
  currentPage: number
  columns: any[]
  pageSize: number
  loading: boolean
  exportOptions: Record<string, any>
  caseId: string | number
  selectedCount: number
}>()

defineEmits<{
  'update:displayMode': [mode: PanelDisplayMode]
  'open-nested-pivot': []
  'selection-change': [selection: TransactionRow[]]
  'update:currentPage': [page: number]
  'update:pageSize': [pageSize: number]
  search: [keyword: string]
  'sort-change': [payload: { prop: string; order: string }]
  'favorite-selected': []
}>()
</script>
