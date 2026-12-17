<template>
  <div class="generic-table-result">
    <div class="generic-vtable" v-loading="loading">
      <el-auto-resizer>
        <template #default="{ height, width }">
          <el-table-v2
            :columns="v2Columns"
            :data="pagedRows"
            :width="width"
            :height="height"
            fixed
          />
        </template>
      </el-auto-resizer>
      <el-empty v-if="!loading && rows.length === 0" description="暂无分析结果" />
    </div>

    <div class="generic-table-footer">
      <el-pagination
        v-model:current-page="currentPage"
        v-model:page-size="pageSize"
        :page-sizes="[50, 100, 200, 500]"
        :total="rows.length"
        layout="total, sizes, prev, pager, next, jumper"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { toRef } from 'vue'
import {
  useGenericTableResult,
  type GenericResultColumn,
  type GenericResultRow,
} from '../composables/useGenericTableResult'

const props = withDefaults(defineProps<{
  plugin?: Record<string, any> | null
  rows?: GenericResultRow[]
  columns?: GenericResultColumn[]
  loading?: boolean
  meta?: Record<string, any>
}>(), {
  plugin: null,
  rows: () => [],
  columns: () => [],
  loading: false,
  meta: () => ({}),
})

const emit = defineEmits<{
  'open-detail': [row: GenericResultRow]
}>()

const {
  currentPage,
  pageSize,
  pagedRows,
  v2Columns,
} = useGenericTableResult({
  rows: toRef(props, 'rows'),
  columns: toRef(props, 'columns'),
  openDetail: row => emit('open-detail', row),
})
</script>
