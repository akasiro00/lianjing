<template>
  <el-dialog
    :model-value="visible"
    title="正在分析中"
    width="400px"
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    :show-close="false"
    align-center
    @update:model-value="$emit('update:visible', $event)"
  >
    <div class="progress-dialog-body">
      <el-progress type="circle" :percentage="progress.percentage" />
      <div class="progress-message">{{ progress.message }}</div>
      <div class="progress-detail">
        正在执行：{{ progress.currentPlugin }} ({{ progress.completed }}/{{ progress.total }})
      </div>
      <div v-if="progress.speed > 0" class="progress-detail">
        速度：{{ progress.speed }} 条/秒 | 剩余时间：{{ formatTime(progress.eta) }}
      </div>
      <div class="progress-actions">
        <el-button type="danger" plain :loading="progress.cancelling" @click="$emit('cancel')">
          强行中止任务
        </el-button>
      </div>
    </div>
  </el-dialog>
</template>

<script setup>
defineProps({
  visible: {
    type: Boolean,
    required: true
  },
  progress: {
    type: Object,
    required: true
  },
  formatTime: {
    type: Function,
    required: true
  }
})

defineEmits(['update:visible', 'cancel'])
</script>
