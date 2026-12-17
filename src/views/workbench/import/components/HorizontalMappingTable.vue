<template>
  <div class="horizontal-mapping-table-wrapper">
    <table class="horizontal-mapping-table">
      <thead>
        <tr>
          <th class="row-header">原始列名</th>
          <th
            v-for="column in completionColumns"
            :key="`completion-${column.key}`"
            class="field-header completion-column completion-field-header"
          >
            <div class="completion-field-title">
              <span>{{ column.label }}</span>
              <el-tag size="small" type="success" effect="plain">补全</el-tag>
            </div>
            <div
              v-if="formatCompletionSource(column.source)"
              class="completion-source"
              :title="formatCompletionSource(column.source)"
            >
              {{ formatCompletionSource(column.source) }}
            </div>
          </th>
          <th v-for="header in group.headers" :key="header" class="field-header">
            <div class="mapping-header-title">
              <span>{{ header }}</span>
              <el-button link type="primary" size="small" @click.stop="configureSplit(header)">
                {{ getColumnSplit(header) ? '修改拆分' : '配置拆分' }}
              </el-button>
            </div>
            <el-tag
              v-if="getSystemFieldForHeader(header)"
              size="small"
              type="success"
              class="mapping-header-tag"
            >
              {{ getSystemFieldForHeader(header) }}
            </el-tag>
            <el-tag
              v-if="group.customValues && group.customValues[header] !== undefined"
              size="small"
              type="warning"
              effect="plain"
              class="mapping-header-tag"
            >
              虚拟列
            </el-tag>
            <div v-if="getColumnSplit(header)" class="split-field-summary">
              <el-tag size="small" type="primary" effect="plain">
                结果一 → {{ getFieldLabel(getColumnSplit(header)?.firstTargetField) }}
              </el-tag>
              <el-tag size="small" type="primary" effect="plain">
                结果二 → {{ getFieldLabel(getColumnSplit(header)?.secondTargetField) }}
              </el-tag>
            </div>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr class="mapping-row">
          <td class="row-header">映射至 ▼</td>
          <td
            v-for="column in completionColumns"
            :key="`completion-${column.key}`"
            class="mapping-cell completion-column completion-mapping-cell"
          >
            <span class="completion-bound-field">{{ column.label }}</span>
          </td>
          <td v-for="header in group.headers" :key="header" class="mapping-cell">
            <div v-if="getColumnSplit(header)" class="split-mapping-cell">
              已按规则拆分为两个字段
            </div>
            <el-select
              v-else
              :model-value="findMappedField(header)"
              placeholder="选择系统字段"
              clearable
              filterable
              size="small"
              class="mapping-select"
              @update:model-value="(val: string) => updateMapping(header, val)"
            >
              <el-option
                v-for="field in fieldDefinitions"
                :key="field.key"
                :label="field.label + (field.required ? ' *' : '')"
                :value="field.key"
              />
              <el-option label="★ 自定义列 (动态)" value="_custom_" />
              <el-option label="⊘ 忽略此列" value="_ignore_" />
            </el-select>
            <el-button
              v-if="findMappedField(header) === 'debit_credit_flag'"
              link
              type="primary"
              size="small"
              class="debit-credit-mapping-button"
              @click.stop="configureDebitCredit(header)"
            >
              {{ hasDebitCreditMappings() ? '修改进出' : '配置进出' }}
            </el-button>
          </td>
        </tr>

        <tr v-for="rowIdx in 5" :key="rowIdx" class="preview-row">
          <td class="row-header">预览 {{ rowIdx }}</td>
          <td
            v-for="column in completionColumns"
            :key="`completion-${column.key}`"
            class="preview-cell completion-column completion-preview-cell"
          >
            <div
              class="completion-preview-value"
              :title="formatCompletionValue(column.value)"
            >
              {{ formatCompletionValue(column.value) }}
            </div>
          </td>
          <td
            v-for="header in group.headers"
            :key="header"
            class="preview-cell"
            :class="getHeaderClass(header)"
          >
            <div class="preview-cell-content">
              <div class="original-value" :title="String(getPreviewValueForHeader(header, rowIdx - 1))">
                {{ getPreviewValueForHeader(header, rowIdx - 1) }}
              </div>
              <div
                v-if="hasCleanedPreviewValue(rowIdx - 1, header)"
                class="cleaned-value"
                :title="String(getCleanedValue(rowIdx - 1, header))"
              >
                <el-icon><Right /></el-icon>
                {{ getCleanedValue(rowIdx - 1, header) }}
              </div>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { Right } from '@element-plus/icons-vue'
import type {
  CompletionPreviewColumn,
  WorkbookCompletionSource,
} from '@/composables/import/workbookCompletion'
import type {
  DataImportColumnSplit,
  DataImportDebitCreditMappings,
} from '../../../../../electron/common/types'

interface FieldDefinition {
  key: string
  label: string
  required: boolean
}

interface Group {
  headers: string[]
  mapping: Record<string, string | string[]>
  columnSplits?: DataImportColumnSplit[]
  debitCreditMappings?: DataImportDebitCreditMappings
  previewData?: Record<string, any>[]
  customValues?: Record<string, any>
}

const props = defineProps<{
  group: Group
  fieldDefinitions: FieldDefinition[]
  cleanedPreviewData: any[]
  completionColumns: CompletionPreviewColumn[]
}>()

const emit = defineEmits<{
  (e: 'update-mapping', header: string, fieldKey: string): void
  (e: 'configure-split', header: string): void
  (e: 'configure-debit-credit', header: string): void
}>()

const findMappedField = (header: string) => {
  const mapping = props.group.mapping || {}

  for (const [fieldKey, mappedHeader] of Object.entries(mapping)) {
    if (Array.isArray(mappedHeader)) {
      if (mappedHeader.includes(header)) {
        return fieldKey.startsWith('_custom_') ? '_custom_' : fieldKey
      }
    } else if (mappedHeader === header) {
      if (fieldKey.startsWith('_custom_')) return '_custom_'
      return fieldKey
    }
  }

  return null
}

const getSystemFieldForHeader = (header: string) => {
  const fieldKey = findMappedField(header)
  if (!fieldKey) return null

  const field = props.fieldDefinitions.find(item => item.key === fieldKey)
  return field ? field.label : null
}

const updateMapping = (header: string, fieldKey: string) => {
  emit('update-mapping', header, fieldKey)
}

const getColumnSplit = (header: string) => (
  props.group.columnSplits?.find(rule => rule.sourceHeader === header)
)

const getFieldLabel = (fieldKey?: string) => (
  props.fieldDefinitions.find(field => field.key === fieldKey)?.label || fieldKey || '-'
)

const configureSplit = (header: string) => {
  emit('configure-split', header)
}

const hasDebitCreditMappings = () => Object.keys(props.group.debitCreditMappings || {}).length > 0

const configureDebitCredit = (header: string) => {
  emit('configure-debit-credit', header)
}

const getPreviewValueForHeader = (header: string, rowIndex: number) => {
  if (!props.group.previewData || !props.group.previewData[rowIndex]) return '-'
  const value = props.group.previewData[rowIndex][header]
  return value === undefined || value === null || value === '' ? '-' : value
}

const getHeaderClass = (header: string) => {
  return findMappedField(header) || getColumnSplit(header) ? 'header-mapped' : ''
}

const getCleanedValue = (rowIndex: number, header: string) => {
  const cleanedRow = props.cleanedPreviewData[rowIndex]
  if (!cleanedRow) return ''

  const split = getColumnSplit(header)
  if (split) {
    return [split.firstTargetField, split.secondTargetField]
      .map(fieldKey => {
        const value = cleanedRow[fieldKey]
        if (value === undefined || value === null || String(value).trim() === '') return ''
        return `${getFieldLabel(fieldKey)}：${value}`
      })
      .filter(Boolean)
      .join(' / ')
  }

  const systemKey = Object.keys(props.group.mapping || {}).find(key => props.group.mapping[key] === header)
  return systemKey ? cleanedRow[systemKey] : ''
}

const hasCleanedPreviewValue = (rowIndex: number, header: string) => {
  const cleanedValue = getCleanedValue(rowIndex, header)
  return cleanedValue !== undefined
    && cleanedValue !== null
    && String(cleanedValue).trim() !== ''
    && cleanedValue !== getPreviewValueForHeader(header, rowIndex)
}

const formatCompletionSource = (source?: WorkbookCompletionSource) => {
  if (!source) return ''
  return source.label ? `${source.sheetName} / ${source.label}` : source.sheetName
}

const formatCompletionValue = (value: unknown) => String(value)
</script>
