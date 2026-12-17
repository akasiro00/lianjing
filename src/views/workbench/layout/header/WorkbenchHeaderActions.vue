<template>
  <div class="workbench-header-actions">
    <button
      type="button"
      class="workbench-search-trigger"
      title="全局搜索 (Ctrl+K)"
      @click="$emit('open-search')"
    >
      <el-icon><Search /></el-icon>
      <span>搜索...</span>
    </button>

    <el-button circle title="AI 助手" @click="$emit('toggle-ai-chat')">
      <template #icon>
        <el-icon :color="showAiChat ? '#409eff' : ''"><Cpu /></el-icon>
      </template>
    </el-button>

    <el-button
      circle
      :title="`当前模式: ${currentThemeLabel} (点击切换)`"
      @click="$emit('toggle-theme')"
    >
      <template #icon>
        <el-icon v-if="currentTheme === 'light'"><Sunny /></el-icon>
        <el-icon v-else-if="currentTheme === 'dark'"><Moon /></el-icon>
        <el-icon v-else><Sunrise /></el-icon>
      </template>
    </el-button>

    <el-divider direction="vertical" />

    <el-button circle title="返回首页" @click="$emit('go-home')">
      <template #icon>
        <el-icon><HomeFilled /></el-icon>
      </template>
    </el-button>
  </div>
</template>

<script setup lang="ts">
import { Cpu, HomeFilled, Moon, Search, Sunrise, Sunny } from '@element-plus/icons-vue'

defineProps<{
  showAiChat: boolean
  currentTheme: 'light' | 'dark' | 'bright'
  currentThemeLabel: string
}>()

defineEmits<{
  (e: 'open-search'): void
  (e: 'toggle-ai-chat'): void
  (e: 'toggle-theme'): void
  (e: 'go-home'): void
}>()
</script>
