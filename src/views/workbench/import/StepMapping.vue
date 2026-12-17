<template>
  <div class="mapping-panel">
    <div v-if="activeGroupKey" class="mapping-content">
      <div v-if="!group || !group.dataType" class="empty-mapping-state">
        <el-icon :size="48"><Collection /></el-icon>
        <p>{{ emptyMappingMessage }}</p>
      </div>

      <div v-else class="mapping-content">
        <MappingToolbar
          :group="group"
          :available-templates="availableTemplates"
          :is-valid="isValid"
          :importing="importing"
          @template-change="handleTemplateChange"
          @add-column="showAddColumnDialog = true"
          @validate="validateGroup"
          @import-group="$emit('import-group', activeGroupKey)"
          @save-template="$emit('save-template', activeGroupKey)"
        />

        <el-alert
          v-if="group.fileSize && group.fileSize > 100 * 1024 * 1024"
          title="特大文件温馨提示"
          type="warning"
          show-icon
          :closable="false"
          class="large-file-warning"
        >
          当前文件体积超过 100MB。系统已自动启用流式解析以防止内存溢出，但导入过程仍可能较耗时，建议可行时先拆分为多个较小文件。
        </el-alert>

        <el-alert
          v-if="completionSummaryTitle"
          :title="completionSummaryTitle"
          type="success"
          show-icon
          :closable="false"
          class="completion-alert"
        />

        <HorizontalMappingTable
          :group="group"
          :field-definitions="fieldDefinitions"
          :cleaned-preview-data="cleanedPreviewData"
          :completion-columns="completionPreviewColumns"
          @update-mapping="updateMapping"
          @configure-split="openSplitDialog"
          @configure-debit-credit="openDebitCreditDialog"
        />

        <div v-if="deduplicationHint" class="deduplication-hint">
          <el-alert :title="deduplicationHint" type="info" show-icon :closable="false" />
        </div>
      </div>
    </div>

    <div v-else class="empty-mapping">
      <el-empty description="请选择左侧分组进行配置" />
    </div>

    <AddVirtualColumnDialog
      v-model:visible="showAddColumnDialog"
      :existing-headers="group?.headers || []"
      @add="handleAddVirtualColumn"
    />
    <ColumnSplitDialog
      v-model:visible="splitDialogVisible"
      :source-header="splitSourceHeader"
      :sample-values="splitSampleValues"
      :field-definitions="fieldDefinitions"
      :existing-split="activeColumnSplit"
      @save="saveColumnSplit"
      @remove="removeColumnSplit"
    />
    <DebitCreditMappingDialog
      v-model:visible="debitCreditDialogVisible"
      :source-header="debitCreditSourceHeader"
      :sample-values="debitCreditSampleValues"
      :existing-mappings="group?.debitCreditMappings"
      @save="saveDebitCreditMappings"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Collection } from '@element-plus/icons-vue'
import type {
  DataImportColumnSplit,
  DataImportDebitCreditMappings,
} from '../../../../electron/common/types'
import { hasFieldInput } from '@/composables/import/importCustomValues'
import {
  getCompletionPreviewColumns,
  getCompletionSummaryItems,
  type WorkbookCompletionSource,
  type WorkbookSheetRole,
} from '@/composables/import/workbookCompletion'
import AddVirtualColumnDialog from './components/AddVirtualColumnDialog.vue'
import ColumnSplitDialog from './components/ColumnSplitDialog.vue'
import DebitCreditMappingDialog from './components/DebitCreditMappingDialog.vue'
import HorizontalMappingTable from './components/HorizontalMappingTable.vue'
import MappingToolbar from './components/MappingToolbar.vue'
import { useStepMappingPreview } from './composables/useStepMappingPreview'

interface FieldDefinition {
  key: string
  label: string
  required: boolean
}

interface Template {
  id: string
  name: string
  isSystem: boolean
  dataType: string
}

interface Group {
  dataType?: string
  selectedTemplateId?: string
  matchScore?: number
  headers: string[]
  mapping: Record<string, string | string[]>
  columnSplits?: DataImportColumnSplit[]
  debitCreditMappings?: DataImportDebitCreditMappings
  previewData?: Record<string, any>[]
  customValues?: Record<string, any>
  completionValues?: Record<string, any>
  completionSources?: Record<string, WorkbookCompletionSource>
  sheetRole?: WorkbookSheetRole
  fileSize?: number
  [key: string]: any
}

const props = defineProps<{
  activeGroupKey: string
  group: Group
  availableTemplates: Template[]
  fieldDefinitions: FieldDefinition[]
  uniqueKeys: string[]
  importing: boolean
}>()

const emit = defineEmits<{
  (e: 'update-mapping', groupKey: string, header: string, fieldKey: string): void
  (e: 'apply-template', groupKey: string, templateId: string): void
  (e: 'import-group', groupKey: string): void
  (e: 'save-template', groupKey: string): void
  (e: 'validate', groupKey: string): void
  (e: 'add-virtual-column', groupKey: string, name: string, defaultValue: string): void
  (e: 'update-column-split', groupKey: string, sourceHeader: string, split: DataImportColumnSplit | null): void
  (e: 'update-debit-credit-mappings', groupKey: string, mappings: DataImportDebitCreditMappings): void
}>()

const showAddColumnDialog = ref(false)
const splitDialogVisible = ref(false)
const splitSourceHeader = ref('')
const debitCreditDialogVisible = ref(false)
const debitCreditSourceHeader = ref('')

const { cleanedPreviewData, deduplicationHint } = useStepMappingPreview(props)

const emptyMappingMessage = computed(() => {
  if (props.group?.sheetRole === 'account_info') {
    return '该 Sheet 已作为开户信息来源，无需导入'
  }
  return '请先在左侧选择该文件的数据类型'
})

const completionSummaryItems = computed(() => {
  if (!props.group || props.group.dataType !== 'bank') return []
  return getCompletionSummaryItems(props.group, props.fieldDefinitions)
})

const completionPreviewColumns = computed(() => {
  if (!props.group || props.group.dataType !== 'bank') return []
  return getCompletionPreviewColumns(props.group, props.fieldDefinitions)
})

const completionSummaryTitle = computed(() => {
  if (completionSummaryItems.value.length === 0) return ''

  const fields = completionSummaryItems.value.map(item => item.label).join('、')
  const sources = [...new Set(completionSummaryItems.value
    .map(item => item.source?.sheetName)
    .filter(Boolean))]

  return sources.length === 1
    ? `已从「${sources[0]}」补全：${fields}`
    : `已从开户信息 Sheet 补全：${fields}`
})

const isValid = computed(() => {
  if (!props.group || props.fieldDefinitions.length === 0) return false
  return props.fieldDefinitions
    .filter(field => field.required)
    .every(field => hasFieldInput(props.group, field.key))
})

const handleTemplateChange = (templateId: string) => {
  if (props.activeGroupKey) {
    emit('apply-template', props.activeGroupKey, templateId)
  }
}

const validateGroup = () => {
  if (props.activeGroupKey) {
    emit('validate', props.activeGroupKey)
  }
}

const updateMapping = (header: string, fieldKey: string) => {
  if (props.activeGroupKey) {
    emit('update-mapping', props.activeGroupKey, header, fieldKey)
  }
}

const handleAddVirtualColumn = (name: string, defaultValue: string) => {
  if (props.activeGroupKey) {
    emit('add-virtual-column', props.activeGroupKey, name, defaultValue)
  }
}

const activeColumnSplit = computed(() => props.group?.columnSplits?.find(
  rule => rule.sourceHeader === splitSourceHeader.value,
))

const splitSampleValues = computed(() => (
  (props.group?.previewData || []).map(row => row[splitSourceHeader.value])
))

const openSplitDialog = (header: string) => {
  splitSourceHeader.value = header
  splitDialogVisible.value = true
}

const saveColumnSplit = (split: DataImportColumnSplit) => {
  if (!props.activeGroupKey) return
  emit('update-column-split', props.activeGroupKey, split.sourceHeader, split)
}

const removeColumnSplit = (sourceHeader: string) => {
  if (!props.activeGroupKey) return
  emit('update-column-split', props.activeGroupKey, sourceHeader, null)
}

const debitCreditSampleValues = computed(() => (
  (props.group?.previewData || []).map(row => row[debitCreditSourceHeader.value])
))

const openDebitCreditDialog = (header: string) => {
  debitCreditSourceHeader.value = header
  debitCreditDialogVisible.value = true
}

const saveDebitCreditMappings = (mappings: DataImportDebitCreditMappings) => {
  if (!props.activeGroupKey) return
  emit('update-debit-credit-mappings', props.activeGroupKey, mappings)
}
</script>
