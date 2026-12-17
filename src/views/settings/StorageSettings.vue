<template>
  <div class="storage-settings">
    <el-card class="storage-settings-card">
      <template #header>
        <div class="storage-settings-card-header">
          <el-icon :size="20"><FolderOpened /></el-icon>
          <span>存储路径配置</span>
        </div>
      </template>

      <StoragePathSection
        v-for="section in sections"
        :key="section.key"
        :heading="section.heading"
        :label="section.label"
        :path="paths[section.key]"
        :description="section.description"
        :divider="section.divider"
        @select="selectPath(section.key)"
      />

      <StorageWarningPanel :items="warningItems" />
    </el-card>

    <el-card class="storage-settings-card">
      <template #header>
        <div class="storage-settings-card-header">
          <el-icon :size="20"><Hide /></el-icon>
          <span>敏感信息显示</span>
        </div>
      </template>
      <el-switch
        :model-value="appStore.maskSensitiveDisplay"
        active-text="表格中脱敏显示证件号、卡号、手机号和姓名"
        @update:model-value="appStore.setMaskSensitiveDisplay(Boolean($event))"
      />
      <p class="storage-settings-mask-hint">
        只影响表格显示，复制、钻取、分析仍使用完整数据。导出时会单独询问是否脱敏。
      </p>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { FolderOpened, Hide } from '@element-plus/icons-vue'
import { useAppStore } from '@/stores/app'
import StoragePathSection from './components/storage-settings/StoragePathSection.vue'
import StorageWarningPanel from './components/storage-settings/StorageWarningPanel.vue'
import { useStorageSettings } from './components/storage-settings/useStorageSettings'

const appStore = useAppStore()
const { sections, paths, warningItems, selectPath } = useStorageSettings()
</script>

<style scoped>
.storage-settings-mask-hint {
  margin: 8px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
