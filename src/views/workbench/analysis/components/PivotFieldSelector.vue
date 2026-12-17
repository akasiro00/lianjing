<template>
  <section class="field-selector-section">
    <div class="section-title">
      <el-icon><DataLine /></el-icon>
      选择要添加到报表的字段：
    </div>
    <div class="search-box">
      <el-input
        :model-value="searchQuery"
        placeholder="搜索字段..."
        :prefix-icon="Search"
        clearable
        size="small"
        @update:model-value="handleSearchChange"
      />
    </div>
    <div class="field-list-wrapper">
      <div
        v-for="field in fields"
        :key="field.field"
        class="field-item"
        :draggable="true"
        @dragstart="emit('drag-field', $event, field.field, 'available')"
      >
        <el-checkbox
          :model-value="usedFields.has(field.field)"
          @change="handleToggle(field.field, $event)"
        >
          <span class="field-label" :title="field.label">{{ field.label }}</span>
        </el-checkbox>
        <el-icon class="drag-icon"><Rank /></el-icon>
      </div>
      <el-empty v-if="fields.length === 0" description="未找到相关字段" :image-size="40" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { DataLine, Rank, Search } from '@element-plus/icons-vue'
import type { FieldInfo } from '@/types/pivot'
import type { PivotConfigDragSource } from '../composables/usePivotConfigPanel'

defineProps<{
  searchQuery: string
  fields: FieldInfo[]
  usedFields: Set<string>
}>()

const emit = defineEmits<{
  'update:searchQuery': [value: string]
  'toggle-field': [field: string, checked: boolean]
  'drag-field': [event: DragEvent, field: string, area: PivotConfigDragSource]
}>()

const handleSearchChange = (value: string | number) => {
  emit('update:searchQuery', String(value ?? ''))
}

const handleToggle = (field: string, value: unknown) => {
  emit('toggle-field', field, Boolean(value))
}
</script>
