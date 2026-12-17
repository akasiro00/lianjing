<template>
  <el-dialog
    v-model="visible"
    title="导入数据校对"
    width="90%"
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    append-to-body
    class="import-error-dialog"
  >
    <div class="import-error-content">
      <el-alert
        title="以下数据因校验失败未能导入，请修正后重试或忽略。"
        type="warning"
        show-icon
        :closable="false"
        class="import-error-alert"
      />

      <div class="import-error-tabs-container">
        <el-tabs v-model="activeFileKey" type="card">
          <el-tab-pane
            v-for="fileError in localErrors"
            :key="fileError.key"
            :label="fileError.fileName"
            :name="fileError.key"
          >
            <ImportErrorFilePanel
              :file-error="fileError"
              :columns="getColumns(fileError)"
              :loading="loading"
              :is-editable="isEditable"
              @batch-edit="openBatchEdit"
              @copy-column="openCopyColumn"
              @discard="discardFile"
              @retry="retryFile"
            />
          </el-tab-pane>
        </el-tabs>
      </div>
    </div>

    <ImportErrorBatchEditDialog
      v-model:visible="batchEditVisible"
      v-model="batchEditForm"
      :columns="batchEditColumns"
      @apply="applyBatchEdit"
    />

    <ImportErrorCopyColumnDialog
      v-model:visible="copyColumnVisible"
      v-model="copyColumnForm"
      :columns="batchEditColumns"
      @apply="applyCopyColumn"
    />

    <!-- Footer for Batch Actions? No, handle per file is safer/clearer -->
    <template #footer>
      <div class="dialog-footer">
        <el-button @click="handleClose">关闭 (放弃剩余)</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import ImportErrorBatchEditDialog from './components/ImportErrorBatchEditDialog.vue'
import ImportErrorCopyColumnDialog from './components/ImportErrorCopyColumnDialog.vue'
import ImportErrorFilePanel from './components/ImportErrorFilePanel.vue'
import { useImportErrorCorrection } from './composables/useImportErrorCorrection'

const props = defineProps<{
  modelValue: boolean;
  errors: any[];
  fieldDefinitionsMap?: Record<string, any[]>;
  loading?: boolean;
}>();

const emit = defineEmits(['update:modelValue', 'retry-import', 'discard-file', 'discard-remaining']);

const visible = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
});

const {
    localErrors,
    activeFileKey,
    batchEditVisible,
    batchEditForm,
    batchEditColumns,
    copyColumnVisible,
    copyColumnForm,
    getColumns,
    isEditable,
    openBatchEdit,
    applyBatchEdit,
    openCopyColumn,
    applyCopyColumn,
    discardFile,
    retryFile,
    removeTab,
    handleClose,
} = useImportErrorCorrection({
    errors: () => props.errors,
    fieldDefinitionsMap: () => props.fieldDefinitionsMap,
    visible,
    emitRetry: (payload) => emit('retry-import', payload),
    emitDiscardFile: (payload) => emit('discard-file', payload),
    emitDiscardRemaining: () => emit('discard-remaining'),
})

defineExpose({
    removeTab
});
</script>
