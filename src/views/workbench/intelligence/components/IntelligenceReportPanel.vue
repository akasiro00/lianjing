<template>
  <div class="intelligence-report-panel" :class="{ collapsed: !panelVisible }">
    <div class="intelligence-report-header" @click="panelVisible = !panelVisible">
      <span class="intelligence-report-title">
        <el-icon><DataAnalysis /></el-icon>
        关联分析报告
      </span>
      <el-icon class="intelligence-report-toggle">
        <component :is="panelVisible ? 'ArrowDown' : 'ArrowUp'" />
      </el-icon>
    </div>

    <div v-show="panelVisible" class="intelligence-report-content">
      <div v-if="!content" class="intelligence-report-empty">
        <el-button type="primary" size="small" :disabled="!hasNodes" @click="$emit('generate')">
          生成分析报告
        </el-button>
      </div>
      <div v-else class="intelligence-report-text-wrapper">
        <div class="intelligence-report-actions">
          <el-button link type="primary" size="small" @click="$emit('copy')">复制</el-button>
          <el-button link type="primary" size="small" @click="$emit('generate')">重新生成</el-button>
        </div>
        <el-scrollbar max-height="300px">
          <div class="intelligence-report-text">{{ content }}</div>
        </el-scrollbar>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { DataAnalysis } from '@element-plus/icons-vue'

const props = defineProps<{
  visible: boolean
  content: string
  hasNodes: boolean
}>()

const emit = defineEmits<{
  (event: 'update:visible', value: boolean): void
  (event: 'generate'): void
  (event: 'copy'): void
}>()

const panelVisible = computed({
  get: () => props.visible,
  set: (value: boolean) => emit('update:visible', value)
})
</script>
