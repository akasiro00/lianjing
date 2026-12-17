<template>
  <div class="trace-analysis-header">
    <div class="trace-analysis-title">活动轨迹分析</div>
    <div class="trace-analysis-controls">
      <el-input
        :model-value="targetName"
        placeholder="输入姓名或身份证号"
        class="trace-target-input"
        @update:model-value="$emit('update:targetName', String($event))"
        @keyup.enter="$emit('run')"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>

      <el-date-picker
        :model-value="dateRange"
        type="daterange"
        range-separator="至"
        start-placeholder="开始日期"
        end-placeholder="结束日期"
        class="trace-date-range"
        @update:model-value="$emit('update:dateRange', $event || [])"
      />

      <el-button type="primary" :loading="loading" @click="$emit('run')">
        开始分析
      </el-button>

      <el-button @click="$emit('load-demo')">
        演示数据
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Search } from '@element-plus/icons-vue'

defineProps<{
  targetName: string
  dateRange: Array<Date | string>
  loading: boolean
}>()

defineEmits<{
  'update:targetName': [value: string]
  'update:dateRange': [value: Array<Date | string>]
  run: []
  'load-demo': []
}>()
</script>
