<template>
  <table class="pivot-table header-table" :style="{ width: `${tableWidth}px` }">
    <thead>
      <tr v-for="(row, rowIndex) in headerRows" :key="row.key">
        <th
          v-if="selectable && rowIndex === 0"
          class="select-header"
          :rowspan="headerRows.length"
        >
          <input
            type="checkbox"
            :checked="isAllRowsSelected"
            :indeterminate.prop="isRowSelectionIndeterminate"
            title="全选透视表行"
            @change="$emit('all-rows-change', $event)"
          />
        </th>
        <th
          v-if="selectable && rowIndex === 0"
          class="index-header"
          :rowspan="headerRows.length"
        >
          序号
        </th>
        <th
          v-for="(cornerCell, cornerIndex) in row.cornerCells"
          :key="'corner-' + cornerIndex"
          class="corner-header"
          :class="cornerCell.cssClass"
          :colspan="cornerCell.colspan"
          :rowspan="cornerCell.rowspan"
        >
          {{ cornerCell.label }}
        </th>
        <th
          v-for="(dataCell, dataIndex) in row.dataCells"
          :key="'data-' + dataIndex"
          :class="[row.isValuesRow ? 'value-header' : 'col-header', { 'is-total': dataCell.isTotal }]"
          :colspan="dataCell.colspan"
        >
          {{ dataCell.label }}
        </th>
      </tr>
    </thead>
  </table>
</template>

<script setup lang="ts">
import type { PivotHeaderRow } from '../utils/pivotResultTable'

defineProps<{
  headerRows: PivotHeaderRow[]
  tableWidth: number
  selectable?: boolean
  isAllRowsSelected: boolean
  isRowSelectionIndeterminate: boolean
}>()

defineEmits<{
  'all-rows-change': [event: Event]
}>()
</script>
