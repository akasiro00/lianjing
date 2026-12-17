<template>
  <div class="pivot-filter-selector" v-loading="loading">
    <div class="pivot-filter-search">
      <el-input
        v-model="searchQuery"
        placeholder="搜索..."
        :prefix-icon="Search"
        clearable
        size="small"
      />
    </div>

    <div class="pivot-filter-actions">
      <el-checkbox
        :model-value="isAllSelected"
        :indeterminate="isIndeterminate"
        @change="handleSelectAll"
      >
        (全部)
      </el-checkbox>
    </div>

    <div class="pivot-filter-options-list">
      <el-checkbox-group v-model="selectedValues">
        <div
          v-for="value in filteredOptions"
          :key="String(value)"
          class="pivot-filter-option-item"
        >
          <el-checkbox :value="value">
            {{ value === null ? '(空白)' : value }}
          </el-checkbox>
        </div>
      </el-checkbox-group>
      <el-empty v-if="filteredOptions.length === 0" description="没有匹配项" :image-size="40" />
    </div>

    <div class="pivot-filter-footer">
      <el-button size="small" @click="$emit('cancel')">取消</el-button>
      <el-button type="primary" size="small" @click="handleConfirm">确定</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { toRef } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { usePivotFilterSelector } from '../composables/usePivotFilterSelector'

const props = defineProps<{
  caseId: string
  dataType: string
  field: string
  initialValues: any[]
}>()

const emit = defineEmits<{
  confirm: [values: any[]]
  cancel: []
}>()

const {
  loading,
  searchQuery,
  selectedValues,
  filteredOptions,
  isAllSelected,
  isIndeterminate,
  handleSelectAll,
} = usePivotFilterSelector({
  caseId: toRef(props, 'caseId'),
  dataType: toRef(props, 'dataType'),
  field: toRef(props, 'field'),
  initialValues: toRef(props, 'initialValues'),
})

const handleConfirm = () => {
  emit('confirm', [...selectedValues.value])
}
</script>
