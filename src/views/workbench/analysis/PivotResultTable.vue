<template>
  <div class="pivot-result-table" :class="{ 'has-row-selection': selectable }">
    <PivotResultFilterBar
      :config="config"
      :available-fields="availableFields"
      @filter-change="handleFilterChange"
    />

    <div class="table-wrapper">
      <div ref="headerWrapperRef" class="header-wrapper" @scroll="handleHeaderScroll">
        <PivotResultHeaderTable
          :header-rows="headerRows"
          :table-width="tableWidth"
          :selectable="selectable"
          :is-all-rows-selected="isAllRowsSelected"
          :is-row-selection-indeterminate="isRowSelectionIndeterminate"
          @all-rows-change="handleAllRowsCheckboxChange"
        />
      </div>

      <div ref="tableContainerRef" class="table-container" @scroll="handleTableScroll">
        <PivotResultBodyTable
          :visible-rows="visibleRows"
          :leaf-column-nodes="leafColumnNodes"
          :selectable="selectable"
          :row-height="virtualScrollConfig.rowHeight"
          :table-width="tableWidth"
          :total-height="totalHeight"
          :offset-y="offsetY"
          :get-display-index="getDisplayIndex"
          :is-selectable-row="isSelectableRow"
          :is-row-selected="isRowSelected"
          :is-row-selection-partial="isRowSelectionPartial"
          :is-row-selection-active="isRowSelectionActive"
          :is-cell-selected="isCellSelected"
          :get-cell-tone-class="getCellToneClass"
          :is-negative="isNegative"
          :has-data="hasData"
          :has-drillable-data="hasDrillableData"
          :format-value="formatValue"
          @row-mousedown="handlePivotRowMouseDown"
          @row-mouseenter="handlePivotRowMouseEnter"
          @row-click="handlePivotRowClick"
          @row-checkbox-change="handleRowCheckboxChange"
          @cell-click="handleCellClick"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, watch } from 'vue'
import type { FieldInfo, PivotResult, PivotValueField } from '@/types/pivot'
import PivotResultBodyTable from './components/PivotResultBodyTable.vue'
import PivotResultFilterBar from './components/PivotResultFilterBar.vue'
import PivotResultHeaderTable from './components/PivotResultHeaderTable.vue'
import { usePivotResultCells } from './composables/usePivotResultCells'
import { usePivotResultSelection } from './composables/usePivotResultSelection'
import { usePivotResultViewport } from './composables/usePivotResultViewport'
import { resolvePivotFieldLabel, resolvePivotValueFieldLabel } from './utils/pivotFieldLabels'
import {
  buildPivotHeaderRows,
  buildPivotLeafColumnNodes,
  buildPivotRenderedRows,
  type PivotLeafColumnNode,
  type PivotRenderedRow
} from './utils/pivotResultTable'

const props = defineProps<{
  result: PivotResult
  availableFields: FieldInfo[]
  loading?: boolean
  emptyValueDisplay?: string
  selectable?: boolean
}>()

const emit = defineEmits<{
  drilldown: [cellInfo: { rowKey: string; colKey: string; label: string }]
  'filter-change': [field: string, values: any[]]
  'selection-change': [cells: Array<{ rowKey: string; colKey: string; label: string }>]
}>()

const config = computed(() => props.result.config)
const rowFields = computed(() => config.value.rowFields)
const resultRef = computed(() => props.result)

const getFieldLabel = (field: string) => {
  return resolvePivotFieldLabel(config.value.dataType, field, props.availableFields)
}

const handleFilterChange = (field: string, values: any[]) => {
  emit('filter-change', field, values)
}

const getValueFieldLabel = (valueField: PivotValueField) => {
  return resolvePivotValueFieldLabel(config.value, valueField)
}

const leafColumnNodes = computed(() => buildPivotLeafColumnNodes(props.result, getValueFieldLabel))
const headerRows = computed(() => buildPivotHeaderRows(props.result, leafColumnNodes.value, getFieldLabel))
const renderedRows = computed(() => buildPivotRenderedRows(props.result))

const {
  buildCellCache,
  clearCellCache,
  formatValue,
  isNegative,
  hasData,
  hasDrillableData,
  getCellToneClass
} = usePivotResultCells({
  result: resultRef,
  emptyValueDisplay: () => props.emptyValueDisplay || '-'
})

const {
  tableContainerRef,
  headerWrapperRef,
  virtualScrollConfig,
  tableWidth,
  offsetY,
  visibleRows,
  totalHeight,
  handleTableScroll,
  handleHeaderScroll,
  initVirtualScroll,
  resetViewport
} = usePivotResultViewport({
  rowFields,
  leafColumnNodes,
  renderedRows,
  isSelectableEnabled: () => Boolean(props.selectable)
})

const getDisplayIndex = (row: PivotRenderedRow) => {
  const index = props.result.rowHeaders.keys.indexOf(row.key)
  return index >= 0 ? index + 1 : ''
}

const {
  rowDragMoved,
  isCellSelected,
  isSelectableRow,
  isRowSelected,
  isRowSelectionPartial,
  isRowSelectionActive,
  isAllRowsSelected,
  isRowSelectionIndeterminate,
  selectSingleRow,
  handlePivotRowMouseDown,
  handlePivotRowMouseEnter,
  handlePivotRowClick,
  handleRowCheckboxChange,
  handleAllRowsCheckboxChange,
  finishRowDragSelection,
  clearCellSelection
} = usePivotResultSelection({
  isSelectableEnabled: () => Boolean(props.selectable),
  renderedRows,
  leafColumnNodes,
  hasData,
  onSelectionChange: (cells) => emit('selection-change', cells)
})

const handleCellClick = (row: PivotRenderedRow, col: PivotLeafColumnNode) => {
  if (!hasData(row, col)) return
  if (row.key === '__GRAND_TOTAL__' || col.colKey === '__GRAND_TOTAL__') return

  if (props.selectable) {
    if (rowDragMoved.value) {
      rowDragMoved.value = false
      return
    }
    selectSingleRow(row)
    return
  }

  emit('drilldown', {
    rowKey: row.key,
    colKey: col.colKey,
    label: `${row.labels.join('/')} - ${col.valueLabel}`
  })
}

defineExpose({
  clearCellSelection
})

onMounted(() => {
  const startTime = performance.now()
  window.addEventListener('mouseup', finishRowDragSelection)
  buildCellCache()

  window.setTimeout(() => {
    initVirtualScroll()
    const endTime = performance.now()
    console.log(`[性能] 透视表渲染耗时：${(endTime - startTime).toFixed(2)}ms, 行数：${renderedRows.value.length}, 虚拟滚动：${virtualScrollConfig.enabled}`)
  }, 100)
})

onUnmounted(() => {
  window.removeEventListener('mouseup', finishRowDragSelection)
  clearCellCache()
})

watch(() => props.result, async () => {
  buildCellCache()
  clearCellSelection()
  await resetViewport(() => nextTick())
}, { deep: false })
</script>
