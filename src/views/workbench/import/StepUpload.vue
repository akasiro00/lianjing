<template>
    <div class="upload-container">
        <h2 class="upload-title">数据导入</h2>
        <p class="upload-subtitle">上传您的数据文件，系统将自动识别数据类型（银行流水、话单等）并进行处理</p>
        
        <div 
            class="upload-area custom-dragger"
            :class="{ 'is-dragover': isDragOver }"
            @click="triggerSelect"
            @drop.prevent="handleDrop"
            @dragover.prevent="onDragOver"
            @dragleave="onDragLeave"
        >
            <el-icon class="import-upload-icon"><upload-filled /></el-icon>
            <div class="el-upload__text">
                <h3>拖拽文件到此处上传</h3>
                <p>支持 Excel (xlsx, xls)、CSV，以及可识别的无扩展名表格文件</p>
                <p class="limit-text">单个文件不超过 50MB</p>
            </div>
            <div class="el-upload__tip">
                或 <span class="browser-btn">点击此处选择文件</span>
            </div>
        </div>

        <div class="password-vault-hint">
            支持自动解密带密码的 Excel，可前往
            <el-button link type="primary" size="small" @click="emit('open-password-settings')">
                密码管理
            </el-button>
            预设银行常用密码
        </div>
    </div>
</template>

<script setup lang="ts">
import { UploadFilled } from '@element-plus/icons-vue'
import { useImportFileSelection } from './composables/useImportFileSelection'

const emit = defineEmits<{
  (e: 'files-selected', paths: string[]): void
  (e: 'open-password-settings'): void
}>()

const {
  isDragOver,
  onDragOver,
  onDragLeave,
  handleDrop,
  triggerSelect,
} = useImportFileSelection(paths => emit('files-selected', paths))
</script>

<style scoped>
.password-vault-hint {
  margin-top: 14px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
}
</style>
