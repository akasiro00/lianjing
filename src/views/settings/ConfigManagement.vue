<template>
  <div class="config-management p-6">
    <el-card shadow="never">
      <template #header>
        <div class="flex justify-between items-center">
          <h2 class="text-lg font-bold">配置管理 (Config Management)</h2>
        </div>
      </template>

      <ConfigPackageCards
        @open-export="openExportDialog"
        @open-import="handleImportClick"
      />
    </el-card>

    <ConfigExportDialog
      v-model="exportDialogVisible"
      v-model:export-options="exportOptions"
      :exporting="exporting"
      @confirm="executeExport"
    />

    <ConfigImportDialog
      v-model="importDialogVisible"
      v-model:import-selection="importSelection"
      :import-package-info="importPackageInfo"
      :importing="importing"
      @confirm="executeImport"
    />
  </div>
</template>

<script setup lang="ts">
import ConfigExportDialog from './components/config-management/ConfigExportDialog.vue'
import ConfigImportDialog from './components/config-management/ConfigImportDialog.vue'
import ConfigPackageCards from './components/config-management/ConfigPackageCards.vue'
import { useConfigPackageTransfer } from './composables/useConfigPackageTransfer'

const {
  exportDialogVisible,
  exporting,
  exportOptions,
  importDialogVisible,
  importing,
  importPackageInfo,
  importSelection,
  openExportDialog,
  executeExport,
  handleImportClick,
  executeImport
} = useConfigPackageTransfer()
</script>
