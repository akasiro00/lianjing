<template>
  <el-container class="workbench-container">
    <WorkbenchHeader 
        :showAIChat="showAIChat"
        @go-home="goHome"
        @open-search="openSearch"
        @toggle-ai-chat="toggleAIChat"
    />

    <div class="workbench-layout-wrapper">
        <WorkbenchMainTabs
          v-model:active-tab="currentTabId"
          :tabs="tabs"
          @tab-remove="closeTab"
          @open-tab="handleOpenTabFromChild"
        />

        <div v-show="showAIChat" class="ai-sidebar">
          <AIChatPanel @close="showAIChat = false" />
        </div>
    </div>

    <CaseSelectorDialog 
      v-model="caseSelectorVisible"
      :cases="caseStore.cases"
      :initialCaseId="caseStore.currentCaseId || undefined"
      :disable-closed="currentTabId === 'import'"
      @confirm="handleCaseSelected"
    />

    <GlobalSearchModal ref="searchModalRef" @select="handleSearchSelect" />
    <CommandPalette />
  </el-container>
</template>

<script setup lang="ts">
import { computed, onMounted, provide, ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useCaseStore, type Case } from '../stores/case'
import { logger } from '@/utils/logger'

import WorkbenchHeader from './workbench/layout/WorkbenchHeader.vue'
import WorkbenchMainTabs from './workbench/layout/WorkbenchMainTabs.vue'
import { useWorkbenchCaseSync } from './workbench/layout/useWorkbenchCaseSync'
import { useWorkbenchTabs } from './workbench/layout/useWorkbenchTabs'
import CaseSelectorDialog from '../components/common/CaseSelectorDialog.vue'
import GlobalSearchModal from '../components/GlobalSearchModal.vue'
import CommandPalette from '../components/common/CommandPalette.vue'
import AIChatPanel from './workbench/AIChatPanel.vue'

const router = useRouter()
const route = useRoute()
const caseStore = useCaseStore()
const {
  tabs,
  currentTabId,
  openTab,
  closeTab,
  handleOpenTabFromChild,
} = useWorkbenchTabs()

const caseSelectorVisible = ref(false)
const showAIChat = ref(false)
const searchModalRef = ref<any>(null)

const openSearch = () => {
    searchModalRef.value?.open()
}

const toggleAIChat = () => {
    showAIChat.value = !showAIChat.value
}

provide('currentCase', computed(() => caseStore.currentCase))
provide('currentCaseId', computed(() => caseStore.currentCaseId))
provide('showCaseSwitcher', () => showCaseSwitcher())
provide('openTab', (id: string, props?: any) => openTab(id, props))

const showCaseSwitcher = async () => {
    if (caseStore.cases.length === 0) await caseStore.fetchCases()
    caseSelectorVisible.value = true
}

const { initializeWorkbench } = useWorkbenchCaseSync({
  router,
  route,
  caseStore,
  showCaseSwitcher,
  openInitialTab: openTab,
})

onMounted(async () => {
    await initializeWorkbench()
})

const goHome = () => router.push('/cases')

const handleCaseSelected = (selectedCase: Case) => {
    // Current Case ID is set in action, which triggers watcher to update URL
    caseStore.setCurrentCaseId(selectedCase.id)
}

const handleSearchSelect = (item: any) => {
    logger.debug('Search selected:', item);
    if (item.type === 'profile') {
        openTab('profile-view', { id: item.id });
    } else {
         // TODO: Handle bank/call result navigation
    }
}
</script>
