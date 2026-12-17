<template>
  <el-dialog
    :model-value="visible"
    class="debit-credit-mapping-dialog"
    :title="editingIndex === null ? '新增' : '编辑'"
    width="min(760px, calc(100vw - 32px))"
    destroy-on-close
    @update:model-value="$emit('update:visible', $event)"
  >
    <el-form label-width="88px" class="debit-credit-entry-form">
      <el-form-item label="原始值" required>
        <el-input v-model="form.sourceValue" maxlength="120" placeholder="请输入" />
      </el-form-item>
      <el-form-item label="映射值" required>
        <el-select v-model="form.direction" placeholder="请输入" class="debit-credit-direction-select">
          <el-option label="进" value="inflow" />
          <el-option label="出" value="outflow" />
        </el-select>
      </el-form-item>
      <el-form-item label="显示顺序" required>
        <el-input-number
          v-model="form.order"
          :min="1"
          :max="9999"
          controls-position="right"
          class="debit-credit-order-input"
        />
      </el-form-item>
      <div class="debit-credit-form-actions">
        <el-button type="primary" @click="confirmEntry">确定</el-button>
        <el-button @click="resetForm">取消</el-button>
      </div>
    </el-form>

    <div class="debit-credit-dictionary-heading">
      <span>数据字典</span>
      <el-tag v-if="rows.length === 0" type="danger" effect="light">请添加字典条目</el-tag>
    </div>
    <el-button :icon="Plus" plain type="primary" class="debit-credit-new-button" @click="resetForm">
      新增
    </el-button>

    <el-table :data="sortedRows" max-height="300" empty-text="暂无字典条目">
      <el-table-column type="index" label="序号" width="72" align="center" />
      <el-table-column prop="sourceValue" label="原始值" min-width="120" show-overflow-tooltip />
      <el-table-column label="映射值" min-width="110" align="center">
        <template #default="{ row }">
          {{ directionLabel(row.direction) }}
        </template>
      </el-table-column>
      <el-table-column prop="order" label="显示顺序" width="110" align="center" />
      <el-table-column label="操作" width="126" align="center">
        <template #default="{ row }">
          <el-button link type="warning" @click="editEntry(row)">编辑</el-button>
          <el-button link type="danger" @click="deleteEntry(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <template #footer>
      <el-button @click="$emit('update:visible', false)">关闭</el-button>
      <el-button type="primary" @click="saveMappings">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Plus } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import {
  getDebitCreditMappingDirection,
  getDebitCreditMappingOrder,
  resolveDebitCreditMapping,
  type DataImportDebitCreditDirection,
  type DataImportDebitCreditMappings,
} from '../../../../../electron/common/importDebitCreditMapping'

interface MappingRow {
  sourceValue: string
  direction: DataImportDebitCreditDirection | ''
  order: number
}

const props = defineProps<{
  visible: boolean
  sourceHeader: string
  sampleValues: unknown[]
  existingMappings?: DataImportDebitCreditMappings
}>()

const emit = defineEmits<{
  (e: 'update:visible', visible: boolean): void
  (e: 'save', mappings: DataImportDebitCreditMappings): void
}>()

const rows = ref<MappingRow[]>([])
const editingIndex = ref<number | null>(null)
const form = ref<MappingRow>({ sourceValue: '', direction: '', order: 1 })

const sortedRows = computed(() => [...rows.value].sort((left, right) => (
  left.order - right.order || left.sourceValue.localeCompare(right.sourceValue, 'zh-CN')
)))

const resetRows = () => {
  const values = new Set<string>()
  Object.keys(props.existingMappings || {}).forEach(value => {
    const normalized = value.trim()
    if (normalized) values.add(normalized)
  })
  props.sampleValues.forEach(value => {
    if (value === undefined || value === null) return
    const normalized = String(value).trim()
    if (normalized) values.add(normalized)
  })

  rows.value = [...values].map((sourceValue, index) => ({
    sourceValue,
    direction: resolveDebitCreditMapping(sourceValue, props.existingMappings) || '',
    order: getDebitCreditMappingOrder(
      Object.entries(props.existingMappings || {})
        .find(([rawValue]) => rawValue.trim() === sourceValue)?.[1],
      index + 1,
    ),
  }))
  resetForm()
}

watch(() => props.visible, visible => {
  if (visible) resetRows()
}, { immediate: true })

const nextOrder = () => Math.max(0, ...rows.value.map(row => row.order)) + 1

const resetForm = () => {
  editingIndex.value = null
  form.value = { sourceValue: '', direction: '', order: nextOrder() }
}

const confirmEntry = () => {
  const sourceValue = form.value.sourceValue.trim()
  if (!sourceValue) {
    ElMessage.warning('请输入原始值')
    return
  }
  if (!form.value.direction) {
    ElMessage.warning('请选择映射值')
    return
  }
  if (rows.value.some((row, index) => row.sourceValue === sourceValue && index !== editingIndex.value)) {
    ElMessage.warning('该原始值已经存在')
    return
  }
  const entry: MappingRow = {
    sourceValue,
    direction: form.value.direction,
    order: form.value.order,
  }
  if (editingIndex.value === null) rows.value.push(entry)
  else rows.value.splice(editingIndex.value, 1, entry)
  resetForm()
}

const editEntry = (row: MappingRow) => {
  const index = rows.value.indexOf(row)
  if (index < 0) return
  editingIndex.value = index
  form.value = { ...row }
}

const deleteEntry = (row: MappingRow) => {
  const index = rows.value.indexOf(row)
  if (index < 0) return
  rows.value.splice(index, 1)
  resetForm()
}

const saveMappings = () => {
  const mappings: DataImportDebitCreditMappings = {}
  sortedRows.value.forEach(row => {
    if (row.direction) {
      mappings[row.sourceValue] = { direction: row.direction, order: row.order }
    }
  })
  emit('save', mappings)
  emit('update:visible', false)
}

const directionLabel = (direction: DataImportDebitCreditDirection | '') => {
  const normalized = direction ? getDebitCreditMappingDirection(direction) : undefined
  return normalized === 'inflow' ? '进' : normalized === 'outflow' ? '出' : '未映射'
}
</script>
