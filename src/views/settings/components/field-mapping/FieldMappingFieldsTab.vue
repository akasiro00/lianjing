<template>
  <div class="field-mapping-searchbar">
    <el-input
      :model-value="searchQuery"
      placeholder="搜索字段 Key 或名称..."
      class="field-mapping-search-input"
      :prefix-icon="Search"
      @update:model-value="$emit('update:searchQuery', String($event))"
    />
    <el-button type="success" plain @click="$emit('add-field')">
      <el-icon><Plus /></el-icon>
      新增字段
    </el-button>
  </div>

  <el-table :data="fields" border stripe height="600">
    <el-table-column prop="key" label="字段 Key" width="250" sortable>
      <template #default="{ row }">
        <span>{{ row.key }}</span>
        <el-tag
          v-if="isSystemField(row.key)"
          type="info"
          size="small"
          class="field-system-tag"
          effect="plain"
        >
          系统
        </el-tag>
      </template>
    </el-table-column>
    <el-table-column label="显示名称 (Label)">
      <template #default="{ row }">
        <el-input
          :model-value="row.value"
          placeholder="请输入中文显示名称"
          @update:model-value="$emit('update-field', row.key, String($event))"
        />
      </template>
    </el-table-column>
    <el-table-column label="操作" width="100" align="center">
      <template #default="{ row }">
        <el-button
          type="danger"
          link
          :icon="Delete"
          :disabled="isSystemField(row.key)"
          :title="isSystemField(row.key) ? '系统内置字段不可删除' : '删除'"
          @click="$emit('remove-field', row.key)"
        >
          删除
        </el-button>
      </template>
    </el-table-column>
  </el-table>
</template>

<script setup lang="ts">
import { Delete, Plus, Search } from '@element-plus/icons-vue'
import type { FieldMappingRow } from './types'

defineProps<{
  fields: FieldMappingRow[]
  searchQuery: string
  isSystemField: (key: string) => boolean
}>()

defineEmits<{
  'update:searchQuery': [value: string]
  'update-field': [key: string, value: string]
  'add-field': []
  'remove-field': [key: string]
}>()
</script>
