<template>
  <div class="workbench-logo-area" @click="$emit('go-home')">
    <div class="workbench-logo-icon">
      <el-icon :size="20" color="#FFFFFF"><DataAnalysis /></el-icon>
    </div>
    <span class="workbench-app-title">廉镜系统</span>
  </div>
</template>

<script setup lang="ts">
import { DataAnalysis } from '@element-plus/icons-vue'

defineEmits<{
  (e: 'go-home'): void
}>()
</script>
