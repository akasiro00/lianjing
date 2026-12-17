<template>
  <section class="storage-path-section">
    <el-divider v-if="divider" />

    <h4 v-if="heading" class="storage-section-title">{{ heading }}</h4>

    <el-form label-width="140px" class="storage-settings-form">
      <el-form-item :label="label">
        <el-input
          :model-value="path"
          readonly
          placeholder="加载中..."
        >
          <template #append>
            <el-button :icon="FolderOpened" @click="$emit('select')">
              选择路径
            </el-button>
          </template>
        </el-input>
      </el-form-item>

      <el-form-item label="路径说明">
        <el-alert
          :title="description"
          type="info"
          :closable="false"
        />
      </el-form-item>
    </el-form>
  </section>
</template>

<script setup lang="ts">
import { FolderOpened } from '@element-plus/icons-vue'

defineProps<{
  heading?: string
  label: string
  path: string
  description: string
  divider?: boolean
}>()

defineEmits<{
  (e: 'select'): void
}>()
</script>
