<template>
  <el-dialog
    :model-value="visible"
    title="导入进度"
    width="400px"
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    :show-close="false"
    align-center
  >
    <div class="import-progress-content">
      <el-progress type="circle" :percentage="progress.percentage" />
      <div class="import-progress-message">{{ progress.message }}</div>
      <div class="import-progress-detail">
        已处理 {{ progress.imported + progress.duplicates }} / 重复: {{ progress.duplicates }}
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
defineProps<{
  visible: boolean
  progress: {
    percentage: number
    message: string
    imported: number
    duplicates: number
  }
}>()
</script>
