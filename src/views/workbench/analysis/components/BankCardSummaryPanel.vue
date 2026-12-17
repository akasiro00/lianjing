<template>
  <div class="bank-data-view">
    <div class="bank-table-shell">
      <VirtualDataTable
        :data="data"
        :columns="columns"
        :total="total"
        :current-page="currentPage"
        :page-size="pageSize"
        :loading="loading"
        server-pagination
        show-export
        :export-options="exportOptions"
        table-name="bank"
        :mark-case-id="caseId"
        :enable-marking="false"
        search-placeholder="输入账号、卡号、户名、开户行或证件号"
        :search-value="searchValue"
        @search="$emit('search', $event)"
        @update:current-page="$emit('update:currentPage', $event)"
        @update:page-size="$emit('update:pageSize', $event)"
        @sort-change="$emit('sort-change', $event)"
        @selection-change="$emit('selection-change', $event)"
      >
        <template #toolbar-actions>
          <el-button
            type="primary"
            :icon="DataAnalysis"
            size="small"
            @click="$emit('open-selected')"
          >
            查看所选流水
          </el-button>
        </template>
      </VirtualDataTable>

      <div v-if="showEmptyHint" class="bank-empty-hint">
        {{ emptyMessage }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { DataAnalysis } from '@element-plus/icons-vue'

import VirtualDataTable from '@/components/common/VirtualDataTable.vue'

defineProps({
  data: {
    type: Array,
    default: () => []
  },
  columns: {
    type: Array,
    default: () => []
  },
  total: {
    type: Number,
    default: 0
  },
  currentPage: {
    type: Number,
    default: 1
  },
  pageSize: {
    type: Number,
    default: 50
  },
  loading: {
    type: Boolean,
    default: false
  },
  exportOptions: {
    type: Object,
    default: () => ({})
  },
  caseId: {
    type: [String, Number],
    default: ''
  },
  searchValue: {
    type: String,
    default: ''
  },
  emptyMessage: {
    type: String,
    default: ''
  },
  showEmptyHint: {
    type: Boolean,
    default: false
  }
})

defineEmits([
  'search',
  'update:currentPage',
  'update:pageSize',
  'sort-change',
  'selection-change',
  'open-selected'
])
</script>
