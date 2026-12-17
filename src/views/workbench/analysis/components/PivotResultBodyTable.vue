<template>
  <div class="table-phantom" :style="{ height: `${totalHeight}px` }"></div>

  <div class="virtual-content" :style="{ transform: `translateY(${offsetY}px)` }">
    <table class="pivot-table data-table" :style="{ width: `${tableWidth}px` }">
      <tbody>
        <tr
          v-for="row in visibleRows"
          :key="'row-' + row.key"
          :class="[row.type, {
            'is-row-selected': isRowSelectionActive(row),
            'is-row-selected-full': isRowSelected(row),
            'is-row-selectable': isSelectableRow(row)
          }]"
          :style="{ height: `${rowHeight}px` }"
          @mousedown="$emit('row-mousedown', row, $event)"
          @mouseenter="$emit('row-mouseenter', row)"
          @click="$emit('row-click', row, $event)"
        >
          <td v-if="selectable" class="select-cell">
            <input
              v-if="isSelectableRow(row)"
              type="checkbox"
              :checked="isRowSelected(row)"
              :indeterminate.prop="isRowSelectionPartial(row)"
              title="选择此透视表行"
              @mousedown.stop
              @click.stop
              @change="$emit('row-checkbox-change', row, $event)"
            />
          </td>
          <td v-if="selectable" class="index-cell">
            {{ getDisplayIndex(row) }}
          </td>
          <td
            v-for="(label, labelIndex) in row.labels"
            v-show="!row.rowspans || row.rowspans[labelIndex] > 0"
            :key="'row-label-' + row.key + '-' + labelIndex"
            class="row-header"
            :class="{ 'is-total': row.type !== 'data' }"
            :rowspan="row.rowspans ? row.rowspans[labelIndex] : 1"
          >
            {{ label }}
          </td>
          <td
            v-for="(col, colIndex) in leafColumnNodes"
            :key="'cell-' + row.key + '-' + colIndex"
            class="data-cell"
            :class="[row.type, col.type, getCellToneClass(col), {
              'is-negative': isNegative(row, col),
              'no-data': !hasData(row, col),
              'is-selected': isCellSelected(row, col)
            }]"
            :style="{ cursor: hasDrillableData(row, col) ? 'pointer' : 'default' }"
            @click.stop="$emit('cell-click', row, col)"
          >
            <span class="cell-value">{{ formatValue(row, col) }}</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import type { PivotLeafColumnNode, PivotRenderedRow } from '../utils/pivotResultTable'

defineProps<{
  visibleRows: PivotRenderedRow[]
  leafColumnNodes: PivotLeafColumnNode[]
  selectable?: boolean
  rowHeight: number
  tableWidth: number
  totalHeight: number
  offsetY: number
  getDisplayIndex: (row: PivotRenderedRow) => number | string
  isSelectableRow: (row: PivotRenderedRow) => boolean
  isRowSelected: (row: PivotRenderedRow) => boolean
  isRowSelectionPartial: (row: PivotRenderedRow) => boolean
  isRowSelectionActive: (row: PivotRenderedRow) => boolean
  isCellSelected: (row: PivotRenderedRow, col: PivotLeafColumnNode) => boolean
  getCellToneClass: (col: PivotLeafColumnNode) => string
  isNegative: (row: PivotRenderedRow, col: PivotLeafColumnNode) => boolean
  hasData: (row: PivotRenderedRow, col: PivotLeafColumnNode) => boolean
  hasDrillableData: (row: PivotRenderedRow, col: PivotLeafColumnNode) => boolean
  formatValue: (row: PivotRenderedRow, col: PivotLeafColumnNode) => string
}>()

defineEmits<{
  'row-mousedown': [row: PivotRenderedRow, event: MouseEvent]
  'row-mouseenter': [row: PivotRenderedRow]
  'row-click': [row: PivotRenderedRow, event: MouseEvent]
  'row-checkbox-change': [row: PivotRenderedRow, event: Event]
  'cell-click': [row: PivotRenderedRow, col: PivotLeafColumnNode]
}>()
</script>
