<template>
  <div class="bank-pivot-analysis">
    <BankPivotModeStrip
      :modes="pivotModes"
      :active-mode="activeMode"
      :active-field="activeField"
      :get-active-option-label="getModeActiveOptionLabel"
      @select="selectMode"
      @command="handleModeCommand"
    >
      <template #meta>
        <span v-if="sourceRowIds.length > 0">范围 {{ sourceRowIds.length }} 条</span>
        <span v-if="summaryTotalRows > 0">原始 {{ summaryTotalRows }} 条</span>
        <span v-if="summaryGroupCount > 0">{{ summaryDisplayLabel }} {{ summaryGroupCount }} 个</span>
      </template>
    </BankPivotModeStrip>

    <main class="pivot-split" :class="`display-${panelDisplayMode}`">
      <BankPivotSummaryPanel
        v-model:display-mode="panelDisplayMode"
        :current-page="summaryPage"
        :page-size="summaryPageSize"
        :visible="showPivotPanel"
        :section-title="summarySectionTitle"
        :selected-count="selectedSummaryRows.length"
        :detail-loading="detailLoading"
        :rows="pagedSummaryRows"
        :total="summaryGroupCount"
        :row-offset="summaryRowOffset"
        :display-label="summaryDisplayLabel"
        :loading="pivotLoading"
        :all-selected="isAllSummarySelected"
        :selection-indeterminate="isSummarySelectionIndeterminate"
        :is-row-selected="isSummaryRowSelected"
        :get-sort-mark="getSummarySortMark"
        @load-selected="loadSelectedSummaryDetails"
        @clear-selection="clearSummarySelection"
        @update:current-page="handleSummaryPageChange"
        @update:page-size="handleSummaryPageSizeChange"
        @sort="handleSummarySort"
        @toggle-all="handleAllSummaryCheckboxChange"
        @toggle-row="handleSummaryCheckboxChange"
        @row-mousedown="handleSummaryRowMouseDown"
        @row-mouseenter="handleSummaryRowMouseEnter"
        @row-click="handleSummaryRowClick"
      />

      <BankPivotDetailPanel
        v-model:display-mode="panelDisplayMode"
        :visible="showDetailPanel"
        :detail-title="detailTitle"
        :rows="detailRows"
        :total="detailTotal"
        :current-page="detailCurrentPage"
        :columns="detailColumns"
        :page-size="detailPageSize"
        :loading="detailLoading"
        :export-options="detailExportOptions"
        :case-id="caseId"
        :selected-count="selectedDetailRows.length"
        @open-nested-pivot="openNestedPivot"
        @selection-change="handleDetailSelectionChange"
        @update:current-page="handleDetailPageChange"
        @update:page-size="handleDetailPageSizeChange"
        @search="handleDetailSearch"
        @sort-change="handleDetailSortChange"
        @favorite-selected="handleFavoriteDetailRows"
      />
    </main>

    <DataFavoriteDialog
      v-model="favoriteDialogVisible"
      :total="favoriteTotal"
      :duplicate-count="favoriteDuplicateCount"
      :submitting="favoriteSubmitting"
      @confirm="handleFavoriteConfirm"
    />

    <BankPivotStatFooter :items="detailStatItems" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { ElMessage } from 'element-plus'
import DataFavoriteDialog from '@/components/common/DataFavoriteDialog.vue'
import { useFavoriteBatchDialog } from '@/composables/useFavoriteBatchDialog'
import BankPivotDetailPanel from './components/BankPivotDetailPanel.vue'
import BankPivotModeStrip from './components/BankPivotModeStrip.vue'
import BankPivotStatFooter from './components/BankPivotStatFooter.vue'
import BankPivotSummaryPanel from './components/BankPivotSummaryPanel.vue'
import { useBankPivotDataLoader } from './composables/useBankPivotDataLoader'
import { useBankPivotDetailState } from './composables/useBankPivotDetailState'
import { useBankPivotModeState } from './composables/useBankPivotModeState'
import { useBankPivotSummaryState } from './composables/useBankPivotSummaryState'
import {
  bankPivotDetailColumns,
  pivotModes
} from './utils/bankPivotConfig'
import { uniqueStringValues } from './utils/bankPivotUtils'

const props = defineProps<{
  caseId: string | number
  title?: string
  sourceTitle?: string
  rowIds?: Array<string | number>
  filters?: Record<string, any>
  globalSearch?: string
}>()

const emit = defineEmits<{
  'open-tab': [payload: { id: string; props?: Record<string, any> }]
}>()

const caseId = computed(() => props.caseId)
const sourceRowIds = computed(() => uniqueStringValues(props.rowIds || []))
const sourceFilters = computed(() => props.filters || {})
const scopeGlobalSearch = computed(() => String(props.globalSearch || props.filters?.__globalSearch || '').trim())
const detailColumns = bankPivotDetailColumns

const {
  activeMode,
  activeField,
  summaryGroupField,
  summaryDisplayLabel,
  summarySectionTitle,
  fetchFields,
  getModeActiveOptionLabel,
  selectModeState
} = useBankPivotModeState(caseId)

const {
  pivotLoading,
  summaryRows,
  summaryTotalRows,
  summaryGroupCount,
  generatePivotSummary
} = useBankPivotDataLoader({
  caseId,
  sourceRowIds,
  filters: sourceFilters,
  globalSearch: scopeGlobalSearch,
  summaryGroupField
})

const {
  detailRows,
  detailLoading,
  detailTitle,
  detailTotal,
  detailCurrentPage,
  selectedDetailRows,
  detailPageSize,
  panelDisplayMode,
  showPivotPanel,
  showDetailPanel,
  detailExportOptions,
  detailStatItems,
  resetDetails,
  applySummaryDetailsSelection,
  handleDetailPageChange,
  handleDetailPageSizeChange,
  handleDetailSearch,
  handleDetailSortChange,
  handleDetailSelectionChange,
  openNestedPivot
} = useBankPivotDetailState({
  caseId,
  sourceRowIds,
  filters: sourceFilters,
  globalSearch: scopeGlobalSearch,
  summaryGroupField,
  summaryDisplayLabel,
  onOpenTab: (payload) => emit('open-tab', payload)
})

const {
  summaryPage,
  summaryPageSize,
  summarySort,
  summaryRowOffset,
  pagedSummaryRows,
  selectedSummaryRows,
  isAllSummarySelected,
  isSummarySelectionIndeterminate,
  isSummaryRowSelected,
  clearSummarySelection,
  loadSelectedSummaryDetails,
  resetSummaryPage,
  setSummarySort,
  getSummarySortMark,
  handleSummaryCheckboxChange,
  handleAllSummaryCheckboxChange,
  handleSummaryRowMouseDown,
  handleSummaryRowMouseEnter,
  handleSummaryRowClick,
  finishSummaryDragSelection
} = useBankPivotSummaryState({
  summaryRows,
  onSelectionChange: applySummaryDetailsSelection,
  onClearSelection: resetDetails
})

const {
  favoriteDialogVisible,
  favoriteDuplicateCount,
  favoriteTotal,
  favoriteSubmitting,
  openFavoriteDialog,
  handleFavoriteConfirm
} = useFavoriteBatchDialog()

const generatePivot = async () => {
  clearSummarySelection()
  resetDetails()
  resetSummaryPage()
  await loadCurrentSummaryPage()
}

const loadCurrentSummaryPage = () => generatePivotSummary({
  page: summaryPage.value,
  pageSize: summaryPageSize.value,
  sortBy: summarySort.value.key,
  sortOrder: summarySort.value.direction,
})

const handleSummaryPageChange = async (page: number) => {
  summaryPage.value = page
  clearSummarySelection()
  resetDetails()
  await loadCurrentSummaryPage()
}

const handleSummaryPageSizeChange = async (pageSize: number) => {
  summaryPageSize.value = pageSize
  summaryPage.value = 1
  clearSummarySelection()
  resetDetails()
  await loadCurrentSummaryPage()
}

const handleSummarySort = async (key: Parameters<typeof setSummarySort>[0]) => {
  setSummarySort(key)
  clearSummarySelection()
  resetDetails()
  await loadCurrentSummaryPage()
}

const selectMode = (modeKey: string, field?: string) => {
  if (selectModeState(modeKey, field)) {
    void generatePivot()
  }
}

const handleModeCommand = (command: { modeKey?: string; field?: string }) => {
  if (!command?.modeKey) return
  selectMode(command.modeKey, command.field)
}

const handleFavoriteDetailRows = () => {
  if (selectedDetailRows.value.length === 0) {
    ElMessage.warning('请先勾选要收藏的流水')
    return
  }

  void openFavoriteDialog({
    caseId: caseId.value,
    targetTable: 'bank',
    dataType: 'bank',
    rows: selectedDetailRows.value,
  })
}

// 合并为单一 watcher：rowIds/filters/globalSearch 同时变化时只触发一次重建；
// source 已是稳定序列化后的字符串，无需 deep。150ms 防抖吸收同一 tick 内的连环变化
let regenerateTimer: ReturnType<typeof setTimeout> | null = null
watch(
  () => [
    JSON.stringify(props.rowIds || []),
    JSON.stringify(props.filters || {}),
    props.globalSearch || '',
  ].join(' '),
  () => {
    if (regenerateTimer) clearTimeout(regenerateTimer)
    regenerateTimer = setTimeout(() => {
      regenerateTimer = null
      void generatePivot()
    }, 150)
  },
)

onMounted(async () => {
  window.addEventListener('mouseup', finishSummaryDragSelection)
  await fetchFields()
  await generatePivot()
})

onUnmounted(() => {
  if (regenerateTimer) clearTimeout(regenerateTimer)
  window.removeEventListener('mouseup', finishSummaryDragSelection)
})
</script>
