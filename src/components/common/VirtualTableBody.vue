<template>
  <div class="table-wrapper" v-loading="loading">
    <el-auto-resizer>
      <template #default="{ height, width }">
        <el-table-v2
          ref="innerTableRef"
          :columns="columns"
          :data="data"
          :width="width"
          :height="height"
          :header-height="headerHeight"
          :row-height="rowHeight"
          fixed
          :sort-by="sortBy"
          :row-event-handlers="rowEventHandlers"
          :row-class="rowClass"
          @column-sort="$emit('column-sort', $event)"
        />
      </template>
    </el-auto-resizer>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ElAutoResizer, ElTableV2, TableV2SortOrder } from 'element-plus'

interface VirtualTableSortBy {
  key: string
  order: TableV2SortOrder
}

defineProps<{
  columns: any[]
  data: any[]
  loading: boolean
  sortBy: VirtualTableSortBy
  rowEventHandlers: Record<string, any>
  rowClass: (row: any) => string
  headerHeight: number
  rowHeight: number
}>()

defineEmits<{
  'column-sort': [payload: any]
}>()

const innerTableRef = ref<any>(null)

defineExpose({
  scrollToRow: (...args: any[]) => innerTableRef.value?.scrollToRow?.(...args),
  table: innerTableRef,
})
</script>
