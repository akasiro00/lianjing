<template>
  <el-config-provider :locale="zhCn">
    <div class="data-warehouse-container">
      <Sidebar
        title="数据分类"
        :items="sidebarItems"
        :current-type="currentDataType"
        @select="handleTypeSelect"
      >
        <template #active-content="{ type }">
          <DataDimensionFilter
            v-model:active-dimension="currentFilterDimension"
            v-model:search="dimensionSearch"
            v-model:selected-values="selectedFilterValues"
            :dimensions="filterDimensions[type] || []"
            :options="dimensionOptions"
            @dimension-change="handleDimensionChange"
            @clear="clearCurrentFilter"
          />
        </template>
      </Sidebar>

      <main class="data-main-content">
        <VirtualDataTable
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          v-model:columns="columnConfig"
          :data="pageData"
          :total="total"
          :loading="loading"
          :search-value="searchKeyword"
          :show-export="true"
          :export-options="exportOptions"
          :table-name="currentDataType"
          :server-pagination="true"
          @search="handleSearch"
          @selection-change="handleSelectionChange"
          @sort-change="handleSortChange"
        >
          <template #toolbar-actions>
            <DataTableActions
              :selected-count="selectedRows.length"
              :show-favorite="currentDataType === 'bank'"
              @favorite-selected="handleFavoriteSelectedRows"
              @delete-selected="handleDeleteData"
              @clear-current="handleClearData"
              @clear-all="handleClearAllData"
            />
          </template>

          <template #context-menu="{ row, close }">
            <div
              v-if="currentDataType === 'bank'"
              class="data-warehouse-menu-item"
              @click="handleTraceTransaction(row, close)"
            >
              <el-icon style="margin-right: 5px"><Connection /></el-icon>
              资金链路追踪
            </div>
          </template>
        </VirtualDataTable>
      </main>

      <DataFavoriteDialog
        v-model="favoriteDialogVisible"
        :total="favoriteTotal"
        :duplicate-count="favoriteDuplicateCount"
        :submitting="favoriteSubmitting"
        @confirm="handleFavoriteConfirm"
      />
    </div>
  </el-config-provider>
</template>

<script setup lang="ts">
import { inject } from 'vue'
import { ElConfigProvider, ElMessage } from 'element-plus'
// @ts-ignore
import zhCn from 'element-plus/dist/locale/zh-cn.mjs'
import { Connection } from '@element-plus/icons-vue'
import Sidebar from '@/components/Sidebar.vue'
import VirtualDataTable from '@/components/common/VirtualDataTable.vue'
import DataFavoriteDialog from '@/components/common/DataFavoriteDialog.vue'
import { useFavoriteBatchDialog } from '@/composables/useFavoriteBatchDialog'
import DataDimensionFilter from './data-warehouse/components/DataDimensionFilter.vue'
import DataTableActions from './data-warehouse/components/DataTableActions.vue'
import {
  useDataWarehouseController,
  type DataWarehouseProps,
} from './data-warehouse/useDataWarehouseController'

const props = defineProps<DataWarehouseProps>()
defineEmits(['open-tab'])

const openTab = inject<(tabName: string, params?: unknown) => void>('openTab')

const {
  currentCaseId,
  currentDataType,
  sidebarItems,
  filterDimensions,
  currentFilterDimension,
  dimensionSearch,
  dimensionOptions,
  selectedFilterValues,
  columnConfig,
  pageData,
  total,
  loading,
  searchKeyword,
  selectedRows,
  currentPage,
  pageSize,
  exportOptions,
  handleTypeSelect,
  handleDimensionChange,
  clearCurrentFilter,
  handleSearch,
  handleSelectionChange,
  handleSortChange,
  handleDeleteData,
  handleClearData,
  handleClearAllData,
  handleTraceTransaction,
} = useDataWarehouseController(props, openTab)

const {
  favoriteDialogVisible,
  favoriteDuplicateCount,
  favoriteTotal,
  favoriteSubmitting,
  openFavoriteDialog,
  handleFavoriteConfirm,
} = useFavoriteBatchDialog()

const handleFavoriteSelectedRows = () => {
  if (currentDataType.value !== 'bank') return
  if (!currentCaseId.value) {
    ElMessage.warning('未指定案件ID')
    return
  }
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请先勾选要收藏的流水')
    return
  }

  void openFavoriteDialog({
    caseId: currentCaseId.value,
    targetTable: 'bank',
    dataType: 'bank',
    rows: selectedRows.value,
  })
}
</script>
