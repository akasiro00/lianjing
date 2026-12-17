<template>
  <div class="virtual-data-table">
    <VirtualTableToolbar
      v-model:search-value="internalSearchKeyword"
      :show-search="showSearch"
      :search-placeholder="searchPlaceholder"
      :enable-column-settings="enableColumnSettings"
      :table-id="tableId"
      :columns="localColumns"
      :check-all="checkAll"
      :is-indeterminate="isIndeterminate"
      :show-export="showExport"
      :exporting="exporting"
      @search="handleSearch"
      @search-input="handleInputDebounced"
      @column-settings-show="initSortable"
      @check-all-change="handleCheckAllChange"
      @column-visible-change="handleColumnVisibleChange"
      @export="handleExport"
    >
      <template #left-tools>
        <slot name="left-tools"></slot>
      </template>
      <template #toolbar-actions>
        <slot name="toolbar-actions"></slot>
      </template>
    </VirtualTableToolbar>

    <VirtualTableBody
      ref="tableRef"
      :columns="v2Columns"
      :data="paginatedData"
      :loading="loading"
      :sort-by="sortBy"
      :row-event-handlers="rowEventHandlers"
      :row-class="rowClass"
      :header-height="compactHeaderHeight"
      :row-height="compactRowHeight"
      @column-sort="handleSort"
    />

    <VirtualTableFooter
      v-model:current-page="internalCurrentPage"
      v-model:page-size="internalPageSize"
      :page-sizes="pageSizes"
      :total="total"
      @size-change="handlePageSizeChange"
      @current-change="handlePageChange"
    />

    <VirtualTableContextMenuHost
      :visible="contextMenuVisible"
      :x="contextMenuX"
      :y="contextMenuY"
      :current-color="markMap[String(currentRowId)]"
      :enable-marking="canUseMarking"
      :show-bank-actions="showBankContextActions"
      :has-cell="Boolean(currentCellKey)"
      :row="currentRowData"
      :cell="currentCellInfo"
      :selected-rows="activeContextRows"
      @mark="handleMarkSelect"
      @command="handleContextCommand"
      @close="closeContextMenu"
    >
      <template #custom="{ row, cell, selectedRows, close }">
        <slot
          name="context-menu"
          :row="row"
          :cell="cell"
          :selected-rows="selectedRows"
          :close="close"
        />
      </template>
    </VirtualTableContextMenuHost>
  </div>
</template>

<script setup lang="ts">
import { useSlots } from 'vue'
import VirtualTableToolbar from '@/components/common/VirtualTableToolbar.vue'
import VirtualTableBody from '@/components/common/VirtualTableBody.vue'
import VirtualTableFooter from '@/components/common/VirtualTableFooter.vue'
import VirtualTableContextMenuHost from '@/components/common/VirtualTableContextMenuHost.vue'
import { useVirtualDataTableController } from './useVirtualDataTableController'
import {
  virtualDataTableEmits,
  virtualDataTableProps,
  type VirtualDataTableEmit,
} from './virtualDataTableProps'

const compactHeaderHeight = 36
const compactRowHeight = 34

const props = defineProps(virtualDataTableProps)
const emit = defineEmits(virtualDataTableEmits)

const slots = useSlots()
const {
  internalSearchKeyword,
  internalCurrentPage,
  internalPageSize,
  sortBy,
  paginatedData,
  handleSort,
  handleSearch,
  handleInputDebounced,
  handlePageSizeChange,
  handlePageChange,
  tableId,
  localColumns,
  checkAll,
  isIndeterminate,
  initSortable,
  handleCheckAllChange,
  handleColumnVisibleChange,
  exporting,
  handleExport,
  markMap,
  contextMenuVisible,
  contextMenuX,
  contextMenuY,
  currentRowId,
  currentRowData,
  currentCellKey,
  currentCellInfo,
  activeContextRows,
  canUseMarking,
  showBankContextActions,
  closeContextMenu,
  handleMarkSelect,
  handleContextCommand,
  tableRef,
  rowClass,
  rowEventHandlers,
  v2Columns,
} = useVirtualDataTableController(props, emit as VirtualDataTableEmit, slots)
</script>
