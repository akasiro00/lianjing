<template>
  <div class="common-data-table">
    <CommonTableToolbar
      v-model:search-value="internalSearchKeyword"
      :show-search="showSearch"
      :search-placeholder="searchPlaceholder"
      :enable-column-settings="enableColumnSettings"
      :columns="localColumns"
      :check-all="checkAll"
      :is-indeterminate="isIndeterminate"
      @search="handleSearch"
      @check-all-change="handleCheckAllChange"
      @column-visible-change="handleColumnVisibleChange"
    >
      <template #left-tools>
        <slot name="left-tools"></slot>
      </template>
      <template #toolbar-actions>
        <slot name="toolbar-actions"></slot>
      </template>
    </CommonTableToolbar>

    <div class="table-wrapper" v-loading="loading">
      <el-table
        ref="tableRef"
        :data="data"
        class="common-data-table__el-table"
        border
        stripe
        height="100%"
        @selection-change="handleSelectionChange"
        @sort-change="handleSortChange"
        @row-contextmenu="onRowContextMenu"
      >
        <el-table-column v-if="showSelection" type="selection" width="55" align="center" fixed />
        <el-table-column v-if="showIndex" type="index" label="序号" width="60" align="center" fixed />

        <el-table-column
          v-for="column in visibleColumns"
          :key="column.key"
          :prop="column.key"
          :label="column.label"
          :min-width="column.minWidth || 120"
          :sortable="column.sortable !== false ? 'custom' : false"
          show-overflow-tooltip
          :class-name="enableColumnDrag ? 'draggable-column' : ''"
        >
          <template #default="scope">
            <slot name="column" :row="scope.row" :col="column">
              {{ scope.row[column.key] }}
            </slot>
          </template>
        </el-table-column>

        <template #empty>
          <slot name="empty">
            <el-empty description="暂无数据" />
          </slot>
        </template>
      </el-table>
    </div>

    <div class="table-footer">
      <el-pagination
        v-model:current-page="internalCurrentPage"
        v-model:page-size="internalPageSize"
        :page-sizes="pageSizes"
        :total="total"
        layout="total, sizes, prev, pager, next, jumper"
        @size-change="handlePageSizeChange"
        @current-change="handlePageChange"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { logger } from '@/utils/logger'
import CommonTableToolbar from './common-data-table/CommonTableToolbar.vue'
import { useCommonColumnDrag } from './common-data-table/useCommonColumnDrag'
import { useCommonDataTableColumns } from './common-data-table/useCommonDataTableColumns'
import { useCommonDataTableState } from './common-data-table/useCommonDataTableState'
import type { ColumnDef } from './common-data-table/types'

export type { ColumnDef } from './common-data-table/types'

interface CommonDataTableProps {
  columns: ColumnDef[]
  data?: any[]
  loading?: boolean
  total?: number
  currentPage?: number
  pageSize?: number
  pageSizes?: number[]
  showSearch?: boolean
  searchPlaceholder?: string
  showSelection?: boolean
  showIndex?: boolean
  enableColumnSettings?: boolean
  enableColumnDrag?: boolean
}

const props = withDefaults(defineProps<CommonDataTableProps>(), {
  data: () => [],
  loading: false,
  total: 0,
  currentPage: 1,
  pageSize: 50,
  pageSizes: () => [50, 100, 200, 500],
  showSearch: true,
  searchPlaceholder: '请输入关键字',
  showSelection: true,
  showIndex: true,
  enableColumnSettings: true,
  enableColumnDrag: true,
})

const emit = defineEmits<{
  'update:currentPage': [value: number]
  'update:pageSize': [value: number]
  'update:columns': [value: ColumnDef[]]
  search: [keyword: string]
  'selection-change': [selection: any[]]
  'sort-change': [sort: any]
  'row-contextmenu': [row: any, column: any, event: Event]
}>()

const tableRef = ref<any>(null)
const tableData = computed(() => props.data)

const {
  internalSearchKeyword,
  internalCurrentPage,
  internalPageSize,
  handleSearch,
  handlePageSizeChange,
  handlePageChange,
} = useCommonDataTableState({
  currentPage: toRef(props, 'currentPage'),
  pageSize: toRef(props, 'pageSize'),
  emitPageChange: value => emit('update:currentPage', value),
  emitPageSizeChange: value => emit('update:pageSize', value),
  emitSearch: keyword => emit('search', keyword),
})

const {
  localColumns,
  visibleColumns,
  checkAll,
  isIndeterminate,
  handleCheckAllChange,
  handleColumnVisibleChange,
} = useCommonDataTableColumns({
  columns: toRef(props, 'columns'),
  emitColumnsChange: columns => emit('update:columns', columns),
})

useCommonColumnDrag({
  tableRef,
  enableColumnDrag: toRef(props, 'enableColumnDrag'),
  visibleColumns,
  localColumns,
})

const handleSelectionChange = (selection: any[]) => {
  emit('selection-change', selection)
}

const handleSortChange = (sort: any) => {
  emit('sort-change', sort)
}

const onRowContextMenu = (row: any, column: any, event: Event) => {
  logger.debug('Row context menu triggered', row)
  emit('row-contextmenu', row, column, event)
}
</script>
