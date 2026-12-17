<template>
  <div class="timeline-header">
    <div class="timeline-filter-row">
      <el-input
        :model-value="searchQuery"
        placeholder="搜索摘要关键词..."
        :prefix-icon="Search"
        clearable
        class="timeline-search-input"
        @update:model-value="$emit('update:searchQuery', String($event || ''))"
      />
      <el-date-picker
        :model-value="dateRange"
        type="daterange"
        range-separator="至"
        start-placeholder="开始日期"
        end-placeholder="结束日期"
        value-format="YYYY-MM-DD"
        class="timeline-date-picker"
        @update:model-value="$emit('update:dateRange', $event as any)"
      />
    </div>
    <div class="timeline-filter-row timeline-type-filters">
      <span class="timeline-filter-label">类型筛选</span>
      <el-checkbox-group
        :model-value="selectedTypes"
        @update:model-value="$emit('update:selectedTypes', $event as any)"
      >
        <el-checkbox label="bank">资金交易</el-checkbox>
        <el-checkbox label="call">通话记录</el-checkbox>
        <el-checkbox label="travel">出行轨迹</el-checkbox>
        <el-checkbox label="booking">订票记录</el-checkbox>
        <el-checkbox label="other">其他</el-checkbox>
      </el-checkbox-group>

      <div class="timeline-view-toggle">
        <el-radio-group
          :model-value="viewMode"
          size="small"
          @update:model-value="$emit('update:viewMode', String($event))"
        >
          <el-radio-button label="list">列表</el-radio-button>
          <el-radio-button label="chart">泳道图</el-radio-button>
        </el-radio-group>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Search } from '@element-plus/icons-vue'
import type { TimelineEventGroup } from './timelinePresentation'

defineProps<{
  searchQuery: string
  dateRange: [string, string] | null
  selectedTypes: TimelineEventGroup[]
  viewMode: string
}>()

defineEmits<{
  'update:searchQuery': [value: string]
  'update:dateRange': [value: [string, string] | null]
  'update:selectedTypes': [value: TimelineEventGroup[]]
  'update:viewMode': [value: string]
}>()
</script>
