<template>
  <div class="workspace-header">
    <div class="header-left">
      <el-button circle @click="$emit('reset')">
        <el-icon><ArrowLeft /></el-icon>
      </el-button>
      <span class="current-type-label">数据导入</span>
      <el-tag type="info" class="file-count-tag">{{ totalFiles }} 个文件</el-tag>
    </div>

    <div class="header-right">
      <el-button @click="$emit('add-files')">
        <el-icon><Plus /></el-icon>
        添加文件
      </el-button>
      <el-button :disabled="!hasFiles" @click="$emit('validate-all')">
        <el-icon><Check /></el-icon>
        全部校对
      </el-button>
      <el-button
        type="primary"
        :disabled="!canImport"
        :loading="importing"
        @click="$emit('import-all')"
      >
        <el-icon><Upload /></el-icon>
        全部导入
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ArrowLeft, Check, Plus, Upload } from '@element-plus/icons-vue'

defineProps<{
  totalFiles: number
  hasFiles: boolean
  canImport: boolean
  importing: boolean
}>()

defineEmits<{
  (event: 'reset'): void
  (event: 'add-files'): void
  (event: 'validate-all'): void
  (event: 'import-all'): void
}>()
</script>
