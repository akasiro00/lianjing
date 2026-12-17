<template>
  <section class="areas-section">
    <div class="section-title">
      将字段拖动到以下区域：
    </div>

    <div class="areas-grid">
      <div class="area-box filter-area" @dragover.prevent @drop="emit('drop-area', $event, 'filter')">
        <div class="area-header">
          <el-icon><Filter /></el-icon>
          <span>筛选器</span>
        </div>
        <div class="area-content">
          <div
            v-for="item in config.filterFields"
            :key="item.field"
            class="area-tag"
            :draggable="true"
            @dragstart="emit('drag-field', $event, item.field, 'filter')"
          >
            <span class="tag-label">{{ getFieldLabel(item.field) }}</span>
            <el-icon class="remove-btn" @click="emit('remove-field', item.field, 'filter')"><Close /></el-icon>
          </div>
          <div v-if="config.filterFields.length === 0" class="area-placeholder"></div>
        </div>
      </div>

      <div class="area-box column-area" @dragover.prevent @drop="emit('drop-area', $event, 'column')">
        <div class="area-header">
          <el-icon><Grid /></el-icon>
          <span>列</span>
        </div>
        <div class="area-content">
          <div
            v-for="field in config.columnFields"
            :key="field"
            class="area-tag"
            :draggable="true"
            @dragstart="emit('drag-field', $event, field, 'column')"
          >
            <span class="tag-label">{{ getFieldLabel(field) }}</span>
            <el-icon class="remove-btn" @click="emit('remove-field', field, 'column')"><Close /></el-icon>
          </div>
          <div v-if="config.columnFields.length === 0" class="area-placeholder"></div>
        </div>
      </div>

      <div class="area-box row-area" @dragover.prevent @drop="emit('drop-area', $event, 'row')">
        <div class="area-header">
          <el-icon><Menu /></el-icon>
          <span>行</span>
        </div>
        <div class="area-content">
          <div
            v-for="field in config.rowFields"
            :key="field"
            class="area-tag"
            :draggable="true"
            @dragstart="emit('drag-field', $event, field, 'row')"
          >
            <span class="tag-label">{{ getFieldLabel(field) }}</span>
            <el-icon class="remove-btn" @click="emit('remove-field', field, 'row')"><Close /></el-icon>
          </div>
          <div v-if="config.rowFields.length === 0" class="area-placeholder"></div>
        </div>
      </div>

      <div class="area-box value-area" @dragover.prevent @drop="emit('drop-area', $event, 'value')">
        <div class="area-header">
          <el-icon><TrendCharts /></el-icon>
          <span>值</span>
        </div>
        <div class="area-content">
          <div
            v-for="(item, idx) in config.valueFields"
            :key="item.field + '-' + idx"
            class="area-tag value-tag"
            :draggable="true"
            @dragstart="emit('drag-field', $event, item.field, 'value', idx)"
          >
            <div class="tag-label-group">
              <span class="agg-type">{{ getAggLabel(item.aggregation) }}</span>
              <span class="tag-label">{{ getFieldLabel(item.field) }}</span>
            </div>
            <el-dropdown trigger="click" @command="handleAggregationCommand(item.field, $event, idx)">
              <el-icon class="settings-btn"><ArrowDown /></el-icon>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="SUM">求和 Σ</el-dropdown-item>
                  <el-dropdown-item command="COUNT">计数 #</el-dropdown-item>
                  <el-dropdown-item command="AVG">平均值 μ</el-dropdown-item>
                  <el-dropdown-item command="MAX">最大值 ↑</el-dropdown-item>
                  <el-dropdown-item command="MIN">最小值 ↓</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <el-icon class="remove-btn" @click="emit('remove-field', item.field, 'value', idx)"><Close /></el-icon>
          </div>
          <div v-if="config.valueFields.length === 0" class="area-placeholder"></div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ArrowDown, Close, Filter, Grid, Menu, TrendCharts } from '@element-plus/icons-vue'
import type { AggregationType, FieldRole, PivotConfig } from '@/types/pivot'
import type { PivotConfigDragSource } from '../composables/usePivotConfigPanel'

defineProps<{
  config: PivotConfig
  getFieldLabel: (field: string) => string
  getAggLabel: (aggregation: AggregationType | undefined) => string
}>()

const emit = defineEmits<{
  'drag-field': [event: DragEvent, field: string, area: PivotConfigDragSource, index?: number]
  'drop-area': [event: DragEvent, area: FieldRole]
  'remove-field': [field: string, area: FieldRole, index?: number]
  'update-value': [field: string, updates: { aggregation: AggregationType }, index?: number]
}>()

const handleAggregationCommand = (
  field: string,
  command: string | number | object,
  index: number
) => {
  emit('update-value', field, { aggregation: String(command) as AggregationType }, index)
}
</script>
