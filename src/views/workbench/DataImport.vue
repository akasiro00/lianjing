<template>
  <div class="data-import-container">

    <div v-if="!hasFiles" class="upload-start-view">
        <StepUpload
            @files-selected="processFiles"
            @open-password-settings="openPasswordSettings"
        />
    </div>

    <div v-else class="import-workspace">
      <ImportWorkspaceHeader
        :total-files="totalFiles"
        :has-files="hasFiles"
        :can-import="hasValidGroups && !importing"
        :importing="importing"
        @reset="resetImport"
        @add-files="triggerAddFiles"
        @validate-all="validateAllGroups"
        @import-all="importAll"
      />

      <div class="workspace-content">
        <FileGroupList 
            :groups="groups"
            v-model:activeGroupKey="activeGroupKey"
            @remove-group="removeGroup"
            @update-group-type="handleGroupTypeChange"
        />

        <StepMapping 
            v-if="activeGroupKey && groups[activeGroupKey]"
            :activeGroupKey="activeGroupKey"
            :group="groups[activeGroupKey]"
            :availableTemplates="availableTemplates"
            :fieldDefinitions="currentFieldDefinitions"
            :uniqueKeys="currentUniqueKeys"
            :importing="importing"
            @update-mapping="updateMapping"
            @update-column-split="updateColumnSplit"
            @update-debit-credit-mappings="updateDebitCreditMappings"
            @type-change="handleGroupTypeChange"
            @apply-template="applyTemplate"
            @import-group="importSingleGroup"
            @save-template="saveAsTemplate"
            @validate="validateGroup"
            @add-virtual-column="handleAddVirtualColumn"
        />
        <div v-else class="empty-mapping">
             <el-empty description="请选择左侧分组进行配置" />
        </div>
      </div>
    </div>
    
    <ImportProgressDialog 
        :visible="progress.show" 
        :progress="progress" 
    />

    <ImportResultDialog
        :visible="showResultDialog"
        :summary="importResultSummary"
        :has-duplicates="duplicateRows.length > 0"
        :has-imported-data="importedDataTypes.size > 0"
        :rebuilding-index="rebuildingIndex"
        @close="closeResultDialog"
        @show-duplicates="showDuplicateDialog = true"
        @rebuild-index="rebuildIndex"
    />

    <FileReadingProgressDialog
        :visible="isReadingFiles"
        :progress="readingProgress"
    />

    <DocumentPasswordPromptDialog
        :visible="passwordPromptVisible"
        :files="lockedFiles"
        :loading="unlockingPasswords"
        :error-message="passwordPromptError"
        @submit="submitManualPassword"
        @close="closePasswordPrompt"
    />

    <ImportErrorDialog
        v-model="showErrorDialog"
        :errors="importErrors"
        :field-definitions-map="fieldDefinitionsCache"
        :loading="retryLoading"
        @retry-import="handleRetryImport"
        @discard-file="handleDiscardErrorFile"
        @discard-remaining="handleDiscardRemainingErrors"
    />

    <DuplicateDataDialog
        v-model:visible="showDuplicateDialog"
        :rows="duplicateRows"
        :columns="duplicateColumns"
        @force-import="handleForceRowImport"
    />
  </div>
</template>

<script setup lang="ts">
import { inject, ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { logger } from '@/utils/logger'

import StepUpload from './import/StepUpload.vue'
import StepMapping from './import/StepMapping.vue'
import ImportErrorDialog from './import/ImportErrorDialog.vue'
import DuplicateDataDialog from './import/components/DuplicateDataDialog.vue'
import FileGroupList from './import/components/FileGroupList.vue'
import FileReadingProgressDialog from './import/components/FileReadingProgressDialog.vue'
import DocumentPasswordPromptDialog from './import/components/DocumentPasswordPromptDialog.vue'
import ImportProgressDialog from './import/components/ImportProgressDialog.vue'
import ImportResultDialog from './import/components/ImportResultDialog.vue'
import ImportWorkspaceHeader from './import/components/ImportWorkspaceHeader.vue'

// ── Composables ────────────────────────────
import { useImportLogic } from '@/composables/useImportLogic'
import { useDataImportConfig } from '@/composables/useDataImportConfig'
import { useImportPageActions } from '@/composables/import/useImportPageActions'

// ── 导入核心 ───────────────────────────────
const {
    groups, activeGroupKey, importing, currentCaseId, progress,
    duplicateRows, duplicateColumns, showDuplicateDialog,
    showResultDialog, importResultSummary, importedDataTypes,
    hasFiles, totalFiles, isReadingFiles, readingProgress,
    passwordPromptVisible, lockedFiles, unlockingPasswords, passwordPromptError,
    submitManualPassword, closePasswordPrompt,
    showErrorDialog, importErrors, retryLoading, rebuildingIndex,
    triggerAddFiles, processFiles, removeGroup, resetImport,
    updateMapping, updateDebitCreditMappings, updateColumnSplit, applyTemplate, resolveCustomValues,
    executeImport, handleForceRowImport, handleRetryImport,
    handleDiscardErrorFile, handleDiscardRemainingErrors,
    rebuildIndex, closeResultDialog,
} = useImportLogic()

// ── 配置管理 ───────────────────────────────
const {
    fieldDefinitionsCache, availableTemplates,
    currentFieldDefinitions, currentUniqueKeys,
    hasValidGroups, fetchDataConfig, updateTemplatesList,
    hasValidMapping, validateGroup, validateAllGroups,
    handleGroupTypeChange, handleAddVirtualColumn, saveAsTemplate,
} = useDataImportConfig(groups, activeGroupKey, currentCaseId, applyTemplate)

const { importSingleGroup, importAll } = useImportPageActions({
    currentCaseId,
    groups,
    hasValidMapping,
    resolveCustomValues,
    executeImport,
})

// ── 快捷跳转密码管理 ────────────────────────
const router = useRouter()
const openWorkbenchTab = inject<((id: string, props?: any) => void) | undefined>('openTab', undefined)
const openPasswordSettings = () => {
    if (openWorkbenchTab) {
        openWorkbenchTab('settings-passwords')
    } else {
        router.push('/settings/passwords')
    }
}

// ── 生命周期 ───────────────────────────────
const cleanupConfigListener = ref<Function | null>(null)

onMounted(() => {
    fetchDataConfig()
    updateTemplatesList()
    if (window.electronAPI?.config) {
        cleanupConfigListener.value = window.electronAPI.config.onConfigChanged(() => {
            logger.info('[DataImport] Config changed, refreshing...')
            fetchDataConfig()
            updateTemplatesList()
        })
    }
})

onUnmounted(() => {
    if (cleanupConfigListener.value) cleanupConfigListener.value()
})
</script>
