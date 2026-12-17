<template>
  <div class="bank-detail-container">
    <header class="bank-detail-header">
      <div class="bank-detail-title-row">
        <h2>{{ title || '交易流水明细' }}</h2>
        <span class="bank-detail-desc">{{ description || '完整银行流水信息' }}</span>
      </div>
      <div class="bank-detail-actions">
        <el-button
          type="warning"
          plain
          size="small"
          :icon="Star"
          :disabled="favoriteSelectionCount === 0"
          @click="handleFavoriteSelectedRows"
        >
          收藏
        </el-button>
        <el-button type="success" size="small" :icon="DataAnalysis" @click="openPivotFromSelection">统计面板</el-button>
        <el-button size="small" :icon="Refresh" :loading="loading" @click="fetchData">刷新</el-button>
      </div>
    </header>

    <main class="bank-detail-main">
      <FocusRowStrip :items="focusRowItems" />

      <div class="bank-detail-table">
        <VirtualDataTable
          :data="rows"
          :columns="columns"
          :total="total"
          :current-page="currentPage"
          :page-size="pageSize"
          :loading="loading"
          server-pagination
          select-all-filtered
          show-export
          :export-options="exportOptions"
          table-name="bank"
          :mark-case-id="caseId"
          :highlight-id="highlightId"
          search-placeholder="输入户名、卡号、对方户名或摘要"
          :search-value="searchKeyword"
          @search="handleSearch"
          @update:current-page="handlePageChange"
          @update:page-size="handlePageSizeChange"
          @sort-change="handleSortChange"
          @selection-change="handleSelectionChange"
          @select-all-filtered="handleSelectAllFiltered"
        />
      </div>
    </main>

    <DataFavoriteDialog
      v-model="favoriteDialogVisible"
      :total="favoriteTotal"
      :duplicate-count="favoriteDuplicateCount"
      :submitting="favoriteSubmitting"
      @confirm="handleFavoriteConfirm"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, toRef } from 'vue'
import { ElMessage } from 'element-plus'
import { DataAnalysis, Refresh, Star } from '@element-plus/icons-vue'
import DataFavoriteDialog from '@/components/common/DataFavoriteDialog.vue'
import VirtualDataTable from '@/components/common/VirtualDataTable.vue'
import { useFavoriteBatchDialog } from '@/composables/useFavoriteBatchDialog'
import FocusRowStrip from './components/FocusRowStrip.vue'
import { useBankPivotLauncher } from './composables/useBankPivotLauncher'
import { useBankTransactionDetail } from './composables/useBankTransactionDetail'
import { bankTransactionColumns } from './utils/bankTransactionColumns'
import { buildFocusRowItems } from './utils/bankTransactionFocus'

const props = defineProps<{
  caseId: string | number
  title?: string
  description?: string
  filters?: Record<string, any>
  globalSearch?: string
  locateQuery?: string
  highlightId?: string | number
  focusRow?: Record<string, any>
  focusFirstResult?: boolean
}>()

const emit = defineEmits<{
  'open-tab': [payload: { id: string; props?: Record<string, any> }]
}>()

const columns = bankTransactionColumns
const focusRow = computed(() => {
  const row = props.focusRow
  return row && typeof row === 'object' && !Array.isArray(row) ? row : null
})
const focusRowItems = computed(() => buildFocusRowItems(focusRow.value))

const {
  rows,
  total,
  currentPage,
  pageSize,
  loading,
  searchKeyword,
  selectedRows,
  selectedAllFiltered,
  highlightId,
  exportOptions,
  fetchData,
  handleSearch,
  handlePageChange,
  handlePageSizeChange,
  handleSortChange,
  handleSelectionChange,
  handleSelectAllFiltered,
} = useBankTransactionDetail({
  caseId: toRef(props, 'caseId'),
  filters: toRef(props, 'filters'),
  globalSearch: toRef(props, 'globalSearch'),
  locateQuery: toRef(props, 'locateQuery'),
  focusRow,
  locateId: toRef(props, 'highlightId'),
  focusFirstResult: toRef(props, 'focusFirstResult'),
})

const { openPivotFromSelection } = useBankPivotLauncher({
  caseId: toRef(props, 'caseId'),
  title: toRef(props, 'title'),
  filters: toRef(props, 'filters'),
  searchKeyword,
  selectedRows,
  selectedAllFiltered,
  total,
  emitOpenTab: payload => emit('open-tab', payload),
})

const {
  favoriteDialogVisible,
  favoriteDuplicateCount,
  favoriteTotal,
  favoriteSubmitting,
  openFavoriteDialog,
  handleFavoriteConfirm,
} = useFavoriteBatchDialog()

const favoriteSelectionCount = computed(() => {
  return selectedAllFiltered.value ? total.value : selectedRows.value.length
})

const handleFavoriteSelectedRows = () => {
  if (selectedAllFiltered.value) {
    if (total.value <= 0) {
      ElMessage.warning('当前没有可收藏的流水')
      return
    }
    void openFavoriteDialog({
      caseId: props.caseId,
      targetTable: 'bank',
      dataType: 'bank',
      filters: exportOptions.value.filters,
      globalSearch: exportOptions.value.globalSearch,
      orderBy: exportOptions.value.orderBy,
      orderDir: exportOptions.value.orderDir as 'asc' | 'desc' | undefined,
    })
    return
  }

  if (selectedRows.value.length === 0) {
    ElMessage.warning('请先勾选要收藏的流水')
    return
  }

  void openFavoriteDialog({
    caseId: props.caseId,
    targetTable: 'bank',
    dataType: 'bank',
    rows: selectedRows.value,
  })
}
</script>
