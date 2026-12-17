<template>
  <div class="table-toolbar">
    <div class="left-tools">
      <div v-if="showSearch" class="search-box">
        <el-input
          v-model="searchModel"
          :placeholder="searchPlaceholder"
          clearable
          class="vdt-search-input"
          @input="$emit('search-input')"
          @keydown.enter="$emit('search')"
          @clear="$emit('search')"
        >
          <template #append>
            <el-button @click="$emit('search')">
              <el-icon><Search /></el-icon>
              搜索
            </el-button>
          </template>
        </el-input>
      </div>
      <slot name="left-tools"></slot>
    </div>

    <div class="right-tools">
      <slot name="toolbar-actions"></slot>

      <el-popover
        v-if="enableColumnSettings"
        placement="bottom"
        :width="200"
        trigger="click"
        :popper-class="`column-setting-popover-${tableId}`"
        @show="$emit('column-settings-show')"
      >
        <template #reference>
          <el-button>
            <el-icon><Setting /></el-icon>
            <span class="vdt-column-settings-label">列设置</span>
            <el-icon><ArrowDown /></el-icon>
          </el-button>
        </template>

        <div class="column-settings-container">
          <div class="column-settings-header">
            <el-checkbox
              :model-value="checkAll"
              :indeterminate="isIndeterminate"
              @change="$emit('check-all-change', $event)"
            >
              全选
            </el-checkbox>
          </div>
          <div class="column-settings-list">
            <div
              v-for="col in columns"
              :key="col.key"
              class="column-setting-item"
            >
              <el-icon class="drag-handle"><Rank /></el-icon>
              <el-checkbox
                :model-value="col.visible"
                @update:model-value="$emit('column-visible-change', col.key, Boolean($event))"
              >
                {{ col.label }}
              </el-checkbox>
            </div>
          </div>
        </div>
      </el-popover>

      <el-button v-if="showExport" type="success" :loading="exporting" @click="$emit('export')">
        <el-icon><Download /></el-icon>
        导出数据
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowDown, Download, Rank, Search, Setting } from '@element-plus/icons-vue'
import type { ColumnDef } from '@/composables/useColumnResize'

const props = defineProps<{
  searchValue: string
  showSearch: boolean
  searchPlaceholder: string
  enableColumnSettings: boolean
  tableId: string
  columns: ColumnDef[]
  checkAll: boolean
  isIndeterminate: boolean
  showExport: boolean
  exporting: boolean
}>()

const emit = defineEmits<{
  'update:searchValue': [value: string]
  search: []
  'search-input': []
  'column-settings-show': []
  'check-all-change': [value: unknown]
  'column-visible-change': [key: string, visible: boolean]
  export: []
}>()

const searchModel = computed({
  get: () => props.searchValue,
  set: value => emit('update:searchValue', value),
})
</script>
