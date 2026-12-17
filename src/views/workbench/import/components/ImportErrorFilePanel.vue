<template>
  <div class="import-error-file-panel">
    <div class="import-error-table-container">
      <VirtualDataTable
        :data="fileError.errors"
        :columns="columns"
        :total="fileError.errors.length"
        :current-page="1"
        :page-size="10000"
        :page-sizes="[10000]"
        :show-search="false"
        :show-selection="false"
        :show-index="true"
      >
        <template #toolbar-actions>
          <el-button type="primary" plain @click="$emit('batch-edit', fileError)">
            <el-icon><Edit /></el-icon>
            批量修改
          </el-button>
          <el-button type="success" plain @click="$emit('copy-column', fileError)">
            <el-icon><DocumentCopy /></el-icon>
            复制列
          </el-button>
        </template>

        <template #column="{ row, col }">
          <template v-if="col.key === 'reason'">
            <el-tag type="danger" size="small">{{ row.reason }}</el-tag>
          </template>
          <template v-else>
            <el-input
              v-model="row.row[col.key]"
              size="small"
              :disabled="!isEditable(row, col.key)"
              :placeholder="col.required ? '必填' : ''"
              :class="{ 'error-field': isEditable(row, col.key) }"
            />
          </template>
        </template>
      </VirtualDataTable>
    </div>

    <div class="import-error-tab-actions">
      <div class="import-error-left-info">
        <template v-if="typeof fileError.importedCount === 'number'">
          已导入 {{ fileError.importedCount }} 条，
        </template>
        共 {{ fileError.errors.length }} 条错误数据
        <span class="import-error-edit-tip">(仅允许修改红色边框的错误字段)</span>
      </div>
      <div class="import-error-right-actions">
        <el-button type="danger" plain @click="$emit('discard', fileError.key)">放弃此文件剩余数据</el-button>
        <el-button type="primary" :loading="loading" @click="$emit('retry', fileError.key)">
          重试导入此文件
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { DocumentCopy, Edit } from '@element-plus/icons-vue'
import VirtualDataTable from '@/components/common/VirtualDataTable.vue'

defineProps<{
  fileError: any
  columns: any[]
  loading?: boolean
  isEditable: (row: any, fieldKey: string) => boolean
}>()

defineEmits(['batch-edit', 'copy-column', 'discard', 'retry'])
</script>
