<template>
  <div class="table-container">
    <div class="drilldown-toolbar">
      <div class="left-tools">
        <el-tag v-if="subject" type="info" size="small">反溯主体：{{ subject }}</el-tag>
        <span class="result-info" :class="{ 'with-subject': Boolean(subject) }">
          共 {{ rows.length }} 条记录
        </span>
      </div>
    </div>

    <div class="table-wrapper">
      <VirtualDataTable
        v-if="rows.length > 0"
        :columns="columns"
        :data="rows"
        :total="rows.length"
        :show-search="true"
        :enable-column-settings="true"
        :show-export="true"
        :export-options="exportOptions || {}"
        :highlight-id="highlightId || ''"
        :table-name="tableName"
      >
        <template #context-menu="{ row, close }">
          <div class="context-menu-item" @click="$emit('reverse-trace', row, close)">
            <el-icon><RefreshRight /></el-icon>
            <span>{{ reverseLabel }}</span>
          </div>
        </template>
      </VirtualDataTable>
      <el-empty v-else :description="emptyDescription" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ElEmpty, ElIcon, ElTag } from 'element-plus'
import { RefreshRight } from '@element-plus/icons-vue'
import VirtualDataTable from '@/components/common/VirtualDataTable.vue'
import type { ColumnDef } from '@/composables/useColumnResize'

withDefaults(defineProps<{
  rows: any[]
  columns: ColumnDef[]
  tableName: string
  reverseLabel: string
  subject?: string
  exportOptions?: Record<string, any>
  highlightId?: string | number | null
  emptyDescription?: string
}>(), {
  subject: '',
  exportOptions: () => ({}),
  highlightId: '',
  emptyDescription: '暂无数据',
})

defineEmits<{
  'reverse-trace': [row: any, close: () => void]
}>()
</script>

