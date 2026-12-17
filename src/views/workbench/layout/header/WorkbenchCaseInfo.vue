<template>
  <div v-if="currentCase" class="workbench-case-info">
    <span class="label">当前案件：</span>
    <el-tag effect="plain" type="primary">
      {{ currentCase.case_name || currentCase.name }}
    </el-tag>
    <el-button
      type="primary"
      link
      :icon="Switch"
      size="small"
      class="workbench-case-switch-button"
      @click="$emit('switch-case')"
    >
      切换
    </el-button>
  </div>
</template>

<script setup lang="ts">
import { Switch } from '@element-plus/icons-vue'
import type { WorkbenchHeaderCase } from './useWorkbenchHeader'

defineProps<{
  currentCase: WorkbenchHeaderCase | null
}>()

defineEmits<{
  (e: 'switch-case'): void
}>()
</script>
