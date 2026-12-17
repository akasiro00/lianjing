<template>
  <section v-show="visible" class="pivot-result-section">
    <div class="section-toolbar">
      <div class="compact-section-info">
        <span class="section-title">{{ sectionTitle }}</span>
      </div>
      <div class="section-actions">
        <div v-if="selectedCount > 0" class="pivot-selection-actions">
          <span class="selection-count">已选 {{ selectedCount }} 行</span>
          <el-button
            type="primary"
            plain
            size="small"
            :loading="detailLoading"
            :disabled="selectedCount === 0"
            @click="$emit('load-selected')"
          >
            加载所选明细
          </el-button>
          <el-button
            size="small"
            :disabled="selectedCount === 0"
            @click="$emit('clear-selection')"
          >
            清空选择
          </el-button>
        </div>
        <el-button
          v-if="displayMode === 'split'"
          :icon="ArrowUp"
          size="small"
          title="向上折叠透视表，只显示具体流水"
          @click="$emit('update:displayMode', 'detail')"
        >
          折叠透视表
        </el-button>
        <el-button
          v-else-if="displayMode === 'pivot'"
          :icon="ArrowDown"
          size="small"
          title="向下展开具体流水，恢复上下分屏"
          @click="$emit('update:displayMode', 'split')"
        >
          展开明细
        </el-button>
      </div>
    </div>

    <div class="section-body">
      <BankPivotSummaryTable
        :current-page="currentPage"
        :page-size="pageSize"
        :rows="rows"
        :total="total"
        :row-offset="rowOffset"
        :display-label="displayLabel"
        :loading="loading"
        :all-selected="allSelected"
        :selection-indeterminate="selectionIndeterminate"
        :is-row-selected="isRowSelected"
        :get-sort-mark="getSortMark"
        @update:current-page="$emit('update:currentPage', $event)"
        @update:page-size="$emit('update:pageSize', $event)"
        @sort="$emit('sort', $event)"
        @toggle-all="$emit('toggle-all', $event)"
        @toggle-row="(row, event) => $emit('toggle-row', row, event)"
        @row-mousedown="(row, event) => $emit('row-mousedown', row, event)"
        @row-mouseenter="$emit('row-mouseenter', $event)"
        @row-click="(row, event) => $emit('row-click', row, event)"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { ArrowDown, ArrowUp } from '@element-plus/icons-vue'
import BankPivotSummaryTable from './BankPivotSummaryTable.vue'
import type { PanelDisplayMode } from '../utils/bankPivotConfig'
import type { SummaryRow } from '../utils/bankPivotUtils'

defineProps<{
  visible: boolean
  displayMode: PanelDisplayMode
  sectionTitle: string
  selectedCount: number
  detailLoading: boolean
  rows: SummaryRow[]
  total: number
  rowOffset: number
  currentPage: number
  pageSize: number
  displayLabel: string
  loading: boolean
  allSelected: boolean
  selectionIndeterminate: boolean
  isRowSelected: (row: SummaryRow) => boolean
  getSortMark: (key: keyof SummaryRow) => string
}>()

defineEmits<{
  'update:displayMode': [mode: PanelDisplayMode]
  'update:currentPage': [page: number]
  'update:pageSize': [pageSize: number]
  'load-selected': []
  'clear-selection': []
  sort: [key: keyof SummaryRow]
  'toggle-all': [event: Event]
  'toggle-row': [row: SummaryRow, event: Event]
  'row-mousedown': [row: SummaryRow, event: MouseEvent]
  'row-mouseenter': [row: SummaryRow]
  'row-click': [row: SummaryRow, event: MouseEvent]
}>()
</script>
