<template>
  <el-header height="50px" class="workbench-header">
    <div class="workbench-header-left">
      <WorkbenchBrand @go-home="emit('go-home')" />
      
      <el-divider direction="vertical" />

      <WorkbenchCaseInfo
        :current-case="currentCase"
        @switch-case="showCaseSwitcher"
      />
    </div>

    <div class="workbench-header-right">
      <WorkbenchNavMenu
        :groups="navGroups"
        @select="handleNavSelect"
      />

      <WorkbenchHeaderActions
        :show-ai-chat="showAIChat"
        :current-theme="currentTheme"
        :current-theme-label="currentThemeLabel"
        @open-search="emit('open-search')"
        @toggle-ai-chat="emit('toggle-ai-chat')"
        @toggle-theme="toggleTheme"
        @go-home="emit('go-home')"
      />
    </div>
  </el-header>
</template>

<script setup lang="ts">
import WorkbenchBrand from './header/WorkbenchBrand.vue'
import WorkbenchCaseInfo from './header/WorkbenchCaseInfo.vue'
import WorkbenchHeaderActions from './header/WorkbenchHeaderActions.vue'
import WorkbenchNavMenu from './header/WorkbenchNavMenu.vue'
import { useWorkbenchHeader } from './header/useWorkbenchHeader'

defineProps<{
  showAIChat: boolean
}>()

const emit = defineEmits<{
  (e: 'go-home'): void
  (e: 'open-search'): void
  (e: 'toggle-ai-chat'): void
}>()

const {
  currentCase,
  currentTheme,
  currentThemeLabel,
  navGroups,
  showCaseSwitcher,
  toggleTheme,
  handleNavSelect
} = useWorkbenchHeader()
</script>
