<template>
  <div class="detail-table-shell">
    <VirtualDataTable
      v-if="rows.length > 0"
      :data="rows"
      :columns="columns"
      :total="total"
      :current-page="currentPage"
      :page-size="pageSize"
      server-pagination
      :loading="loading"
      :show-export="true"
      :export-options="exportOptions"
      table-name="bank"
      :mark-case-id="caseId"
      search-placeholder="输入户名、卡号、对方户名或摘要"
      @selection-change="$emit('selection-change', $event)"
      @update:current-page="$emit('update:currentPage', $event)"
      @update:page-size="$emit('update:pageSize', $event)"
      @search="$emit('search', $event)"
      @sort-change="$emit('sort-change', $event)"
    >
      <template #toolbar-actions>
        <el-tag v-if="selectedCount > 0" size="small" type="info">
          已选 {{ selectedCount }}
        </el-tag>
        <el-button
          type="warning"
          plain
          size="small"
          :icon="Star"
          :disabled="selectedCount === 0"
          @click="$emit('favorite-selected')"
        >
          收藏
        </el-button>
      </template>
    </VirtualDataTable>
    <el-empty v-else :description="loading ? '正在加载明细' : '暂无明细数据'" :image-size="90" />
  </div>
</template>

<script setup lang="ts">
import { Star } from '@element-plus/icons-vue'
import VirtualDataTable from '@/components/common/VirtualDataTable.vue'

defineProps<{
  rows: any[]
  total: number
  currentPage: number
  columns: any[]
  pageSize: number
  loading: boolean
  exportOptions: Record<string, any>
  caseId: string | number
  selectedCount: number
}>()

defineEmits<{
  'update:currentPage': [page: number]
  'update:pageSize': [pageSize: number]
  search: [keyword: string]
  'sort-change': [payload: { prop: string; order: string }]
  'selection-change': [selection: any[]]
  'favorite-selected': []
}>()
</script>
