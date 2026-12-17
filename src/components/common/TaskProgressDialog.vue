/**
 * @file TaskProgressDialog.vue
 * @description 任务进度对话框组件
 * @date 2026-04-01
 */

<template>
  <el-dialog
    v-model="visible"
    :title="progressConfig.title"
    width="450px"
    :close-on-click-modal="false"
    :close-on-press-escape="progressConfig.canCancel"
    :show-close="progressConfig.canCancel"
  >
    <div class="task-progress-dialog">
      <!-- 进度条 -->
      <div class="progress-section">
        <el-progress
          :percentage="progressConfig.progress"
          :status="progressStatus"
          :stroke-width="20"
        >
          <template v-if="progressConfig.progress < 100" #default>
            <span class="progress-text">{{ progressConfig.message }}</span>
          </template>
        </el-progress>
      </div>

      <!-- 任务信息 -->
      <div class="info-section">
        <div class="info-row">
          <span class="info-label">已用时间：</span>
          <span class="info-value">{{ progressConfig.elapsedTime }}</span>
        </div>
        <div v-if="progressConfig.message" class="info-row">
          <span class="info-label">当前状态：</span>
          <span class="info-value">{{ progressConfig.message }}</span>
        </div>
      </div>

      <!-- 操作按钮 -->
      <div class="action-section">
        <el-button
          v-if="progressConfig.canCancel && progressConfig.status === 'running'"
          type="danger"
          plain
          @click="handleCancel"
        >
          <el-icon><Close /></el-icon>
          取消任务
        </el-button>
        <el-button
          v-if="progressConfig.status === 'completed'"
          type="primary"
          @click="handleClose"
        >
          关闭
        </el-button>
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Close } from '@element-plus/icons-vue'
import { TaskProgressService } from '@/services/TaskProgressService'

const visible = TaskProgressService.getProgressVisible()
const progressConfig = TaskProgressService.getProgressConfig()

// 进度条状态
const progressStatus = computed(() => {
  if (progressConfig.status === 'completed') return 'success'
  if (progressConfig.status === 'failed') return 'exception'
  return undefined
})

// 取消任务
const handleCancel = async () => {
  const taskId = TaskProgressService.getCurrentTaskId()
  if (taskId) {
    await TaskProgressService.cancelTask(taskId)
  }
}

// 关闭对话框
const handleClose = () => {
  TaskProgressService.hideProgress()
}
</script>
