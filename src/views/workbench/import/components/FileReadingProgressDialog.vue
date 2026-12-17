<template>
  <el-dialog
    :model-value="visible"
    title="正在读取文件"
    width="360px"
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    :show-close="false"
  >
    <div class="file-reading-progress">
      <el-progress
        :percentage="percentage"
        :status="isFinished ? 'success' : ''"
      />
      <div class="file-reading-progress__text">
        正在解析: {{ progress.current }} / {{ progress.total }}
      </div>
      <div v-if="progress.statusText" class="file-reading-progress__status">
        {{ progress.statusText }}
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  visible: boolean
  progress: {
    current: number
    total: number
    statusText?: string
  }
}>()

const percentage = computed(() =>
  props.progress.total > 0
    ? Math.round((props.progress.current / props.progress.total) * 100)
    : 0,
)

const isFinished = computed(() =>
  props.progress.total > 0 && props.progress.current === props.progress.total,
)
</script>

<style scoped>
.file-reading-progress__status {
  margin-top: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  word-break: break-all;
}
</style>
