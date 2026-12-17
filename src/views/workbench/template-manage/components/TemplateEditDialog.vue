<template>
  <el-dialog
    :model-value="visible"
    :title="dialogTitle"
    width="760px"
    @update:model-value="$emit('update:visible', $event)"
  >
    <el-form label-width="86px" class="template-edit-form" @submit.prevent>
      <el-form-item :label="template?.dataType === 'bank' ? '方案名称' : '模板名称'">
        <el-input v-model="draftName" maxlength="60" show-word-limit placeholder="留空时自动使用“数据类型年月日时分秒”" />
      </el-form-item>
      <el-form-item label="数据类型">
        <el-input :model-value="dataTypes[template?.dataType || ''] || template?.dataType || ''" disabled />
      </el-form-item>
      <el-form-item v-if="requiresSample" label="验证样本">
        <el-input :model-value="sampleFilePath" readonly placeholder="请选择 Excel 或 CSV 样本">
          <template #append>
            <el-button @click="$emit('select-sample')">选择文件</el-button>
          </template>
        </el-input>
      </el-form-item>
    </el-form>

    <div class="template-edit-table">
      <div class="template-edit-table__header">
        <strong>字段映射</strong>
        <el-button size="small" plain type="primary" @click="addRow">添加字段</el-button>
      </div>

      <el-table :data="editableRows" border max-height="360">
        <el-table-column label="系统字段" min-width="180">
          <template #default="{ row }">
            <el-select v-model="row.target" filterable placeholder="选择字段" class="template-edit-table__select">
              <el-option
                v-for="field in fieldOptions"
                :key="field.key"
                :label="field.label"
                :value="field.key"
              />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="原始列名" min-width="260">
          <template #default="{ row }">
            <el-input v-model="row.source" placeholder="多个列名用逗号分隔" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="90" align="center">
          <template #default="{ $index }">
            <el-button text type="danger" size="small" @click="removeRow($index)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <template #footer>
      <el-button @click="$emit('update:visible', false)">取消</el-button>
      <el-button type="primary" :loading="saving" @click="submit">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { dataTypes, getDataConfig } from '@/utils/fields'
import type { Template } from '@/utils/templateManager'

interface EditableMappingRow {
  target: string
  source: string
}

const props = defineProps<{
  visible: boolean
  template: Template | null
  mode: 'edit' | 'copy'
  requiresSample: boolean
  sampleFilePath: string
  saving: boolean
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  'select-sample': []
  save: [payload: { name: string; mappings: Record<string, string | string[]> }]
}>()

const draftName = ref('')
const editableRows = ref<EditableMappingRow[]>([])

const dialogTitle = computed(() => {
  const suffix = props.template?.dataType === 'bank' ? '适配方案' : '模板'
  return props.mode === 'copy' ? `复制为用户${suffix}` : `编辑用户${suffix}`
})

const fieldOptions = computed(() => {
  const dataType = props.template?.dataType
  if (!dataType) return []
  return (getDataConfig()[dataType]?.fields || []).map((field: any) => ({
    key: field.key,
    label: `${field.label || field.key} (${field.key})`,
  }))
})

const splitHeaders = (source: string) => source
  .split(/[,，]/)
  .map(item => item.trim())
  .filter(Boolean)

const buildRowsFromTemplate = (template: Template): EditableMappingRow[] => {
  const grouped: Record<string, string[]> = {}

  if (template.isSystem) {
    Object.entries(template.mappings || {}).forEach(([header, systemKey]) => {
      const key = String(systemKey)
      if (!grouped[key]) grouped[key] = []
      grouped[key].push(header)
    })
  } else {
    Object.entries(template.mappings || {}).forEach(([systemKey, headers]) => {
      const values = Array.isArray(headers) ? headers : [headers]
      grouped[systemKey] = values.map(item => String(item))
    })
  }

  return Object.entries(grouped).map(([target, headers]) => ({
    target,
    source: headers.join(', '),
  }))
}

watch(
  () => [props.visible, props.template, props.mode] as const,
  ([visible, template, mode]) => {
    if (!visible || !template) return
    draftName.value = mode === 'copy' ? `${template.name} 副本` : template.name
    editableRows.value = buildRowsFromTemplate(template)
  },
  { immediate: true }
)

const addRow = () => {
  editableRows.value.push({ target: '', source: '' })
}

const removeRow = (index: number) => {
  editableRows.value.splice(index, 1)
}

const submit = () => {
  const name = draftName.value.trim()

  const mappings: Record<string, string | string[]> = {}
  for (const row of editableRows.value) {
    const target = row.target.trim()
    const headers = splitHeaders(row.source)
    if (!target && headers.length === 0) continue
    if (!target || headers.length === 0) {
      ElMessage.warning('字段映射需同时选择系统字段并填写原始列名')
      return
    }
    mappings[target] = headers.length === 1 ? headers[0] : headers
  }

  if (Object.keys(mappings).length === 0) {
    ElMessage.warning('至少保留一个字段映射')
    return
  }

  emit('save', { name, mappings })
}
</script>
