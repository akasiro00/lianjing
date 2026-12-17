<template>
  <div class="analysis-result-table">
    <div v-if="hasError" class="analysis-result-error">
      <el-empty :description="errorMessage" :image-size="100">
        <template #image>
          <span class="analysis-error-icon">!</span>
        </template>
      </el-empty>
    </div>

    <VirtualDataTable
      v-else
      v-model:current-page="currentPage"
      v-model:page-size="pageSize"
      :data="paginatedData"
      :columns="tableColumns"
      :total="total"
      :show-search="true"
      :show-selection="false"
      :show-index="true"
      show-export
      :export-options="exportOptions"
      :enable-marking="true"
      :table-name="effectiveTableName"
      :mark-case-id="caseId"
      @search="handleSearch"
      @sort-change="handleSortChange"
    >
      <template #column="{ row, col }">
        <span v-if="col.key === 'isTarget'">
          <el-tag :type="row.isTarget ? 'danger' : 'info'" size="small">
            {{ row.isTarget ? '目标' : '关联' }}
          </el-tag>
        </span>
        <span v-else-if="col.key === 'details'">
          <el-button link type="primary" size="small" @click="showDetailsList(row)">
            查看详情 ({{ row.frequency || (row.details ? row.details.split(',').length : 0) }})
          </el-button>
        </span>
        <span v-else>
          {{ formatValue(row[col.key]) }}
        </span>
      </template>

      <template #context-menu="{ row, close }">
        <div v-if="row._source_table" class="analysis-result-menu-item" @click="handleViewOriginal(row, close)">
          <span>查看原始数据详情</span>
        </div>
        <div v-if="isRelationshipAnalysis" class="analysis-result-menu-item" @click="handleViewRelationship(row, close)">
          <span>查看往来详情</span>
        </div>
        <div v-if="isFastPassAnalysis" class="analysis-result-menu-item" @click="handleViewDetails(row, close)">
          <span>查看交易明细</span>
        </div>
      </template>
    </VirtualDataTable>

    <AnalysisResultDetailsDialog
      v-model:visible="detailsListVisible"
      :records="currentDetailsList"
    />
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import VirtualDataTable from '@/components/common/VirtualDataTable.vue'
import AnalysisResultDetailsDialog from './AnalysisResultDetailsDialog.vue'
import { useAnalysisResultTableData } from './useAnalysisResultTableData'

const props = defineProps({
  data: {
    type: [Array, Object],
    default: () => []
  },
  analysisType: {
    type: String,
    default: ''
  },
  reportId: {
    type: Number,
    default: null
  },
  caseId: {
    type: [String, Number],
    default: ''
  },
  meta: {
    type: Object,
    default: () => ({})
  }
})

const emit = defineEmits(['view-original', 'view-relationship', 'view-details'])

const {
  currentPage,
  pageSize,
  hasError,
  errorMessage,
  paginatedData,
  tableColumns,
  total,
  exportOptions,
  formatValue,
  handleSearch,
  handleSortChange
} = useAnalysisResultTableData(props)

const isRelationshipAnalysis = computed(() => props.analysisType === 'com.sjfx.system.relationship-circle')
const isFastPassAnalysis = computed(() => props.analysisType === 'com.sjfx.system.fast-pass')

const effectiveTableName = computed(() => {
  if (props.meta?.sourceTable) return props.meta.sourceTable
  if (props.analysisType === 'com.sjfx.system.large-amount') return 'bank'
  return 'analysis_results'
})

const closeContextMenu = (close) => {
  if (typeof close === 'function') close()
}

const handleViewOriginal = (row, close) => {
  if (row) emit('view-original', row)
  closeContextMenu(close)
}

const handleViewRelationship = (row, close) => {
  if (row) emit('view-relationship', row)
  closeContextMenu(close)
}

const handleViewDetails = (row, close) => {
  if (row) emit('view-details', row)
  closeContextMenu(close)
}

const detailsListVisible = ref(false)
const currentDetailsList = ref([])

const showDetailsList = (row) => {
  if (!row.details) return

  currentDetailsList.value = String(row.details)
    .split(',')
    .map(item => ({ content: item.trim() }))
  detailsListVisible.value = true
}
</script>
