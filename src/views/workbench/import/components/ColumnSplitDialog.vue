<template>
  <el-dialog
    :model-value="visible"
    class="column-split-dialog"
    title="拆分组合列"
    width="min(760px, calc(100vw - 32px))"
    destroy-on-close
    @update:model-value="$emit('update:visible', $event)"
  >
    <el-form label-width="110px" class="column-split-form">
      <el-form-item label="原始列">
        <el-input :model-value="sourceHeader" disabled />
      </el-form-item>

      <el-form-item label="拆分方式">
        <el-select v-model="mode" class="split-rule-control">
          <el-option label="提取连续数字" value="digits" />
          <el-option label="从首个汉字处分开" value="chinese_boundary" />
          <el-option label="按分隔符" value="delimiter" />
          <el-option label="按字符长度" value="fixed_length" />
        </el-select>
      </el-form-item>

      <el-form-item v-if="mode === 'delimiter'" label="分隔符">
        <el-input
          v-model="delimiter"
          maxlength="32"
          placeholder="例如：|、-、空格"
          class="split-rule-control"
        />
      </el-form-item>

      <template v-if="mode === 'fixed_length'">
        <el-form-item label="截取方向">
          <el-select v-model="fixedSide" class="split-rule-control">
            <el-option label="从左侧截取为结果一" value="left" />
            <el-option label="从右侧截取为结果二" value="right" />
          </el-select>
        </el-form-item>
        <el-form-item label="字符长度">
          <el-input-number v-model="length" :min="1" :max="10000" />
        </el-form-item>
      </template>

      <div class="split-target-grid">
        <el-form-item label="结果一映射至">
          <el-select v-model="firstTargetField" filterable class="split-target-select">
            <el-option
              v-for="field in fieldDefinitions"
              :key="field.key"
              :label="field.label + (field.required ? ' *' : '')"
              :value="field.key"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="结果二映射至">
          <el-select v-model="secondTargetField" filterable class="split-target-select">
            <el-option
              v-for="field in fieldDefinitions"
              :key="field.key"
              :label="field.label + (field.required ? ' *' : '')"
              :value="field.key"
            />
          </el-select>
        </el-form-item>
      </div>
    </el-form>

    <div class="split-preview-title">拆分预览（最多 5 条）</div>
    <el-table :data="previewRows" border stripe max-height="280">
      <el-table-column prop="original" label="原始内容" min-width="250" show-overflow-tooltip />
      <el-table-column prop="first" label="结果一" min-width="180" show-overflow-tooltip />
      <el-table-column prop="second" label="结果二" min-width="180" show-overflow-tooltip />
    </el-table>

    <template #footer>
      <el-button v-if="existingSplit" type="danger" plain @click="removeSplit">取消拆分</el-button>
      <el-button @click="$emit('update:visible', false)">关闭</el-button>
      <el-button type="primary" @click="saveSplit">应用拆分</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  splitColumnValue,
  type DataImportColumnSplit,
  type DataImportColumnSplitMode,
} from '../../../../../electron/common/importColumnSplit'

interface FieldDefinition {
  key: string
  label: string
  required: boolean
}

const props = defineProps<{
  visible: boolean
  sourceHeader: string
  sampleValues: unknown[]
  fieldDefinitions: FieldDefinition[]
  existingSplit?: DataImportColumnSplit
}>()

const emit = defineEmits<{
  (e: 'update:visible', visible: boolean): void
  (e: 'save', split: DataImportColumnSplit): void
  (e: 'remove', sourceHeader: string): void
}>()

const mode = ref<DataImportColumnSplitMode>('digits')
const delimiter = ref('')
const length = ref(1)
const fixedSide = ref<'left' | 'right'>('left')
const firstTargetField = ref('')
const secondTargetField = ref('')

const currentRule = computed<DataImportColumnSplit>(() => ({
  sourceHeader: props.sourceHeader,
  mode: mode.value,
  firstTargetField: firstTargetField.value,
  secondTargetField: secondTargetField.value,
  ...(mode.value === 'delimiter' ? { delimiter: delimiter.value } : {}),
  ...(mode.value === 'fixed_length' ? {
    length: length.value,
    fixedSide: fixedSide.value,
  } : {}),
}))

const previewRows = computed(() => props.sampleValues.slice(0, 5).map(value => {
  const [first, second] = splitColumnValue(value, currentRule.value)
  return { original: String(value ?? ''), first, second }
}))

watch(() => props.visible, visible => {
  if (!visible) return
  const split = props.existingSplit
  mode.value = split?.mode || 'digits'
  delimiter.value = split?.delimiter || ''
  length.value = split?.length || 1
  fixedSide.value = split?.fixedSide || 'left'
  firstTargetField.value = split?.firstTargetField || ''
  secondTargetField.value = split?.secondTargetField || ''
}, { immediate: true })

const saveSplit = () => {
  if (mode.value === 'delimiter' && !delimiter.value) {
    ElMessage.warning('请输入分隔符')
    return
  }
  if (!firstTargetField.value || !secondTargetField.value) {
    ElMessage.warning('请选择两个拆分结果对应的系统字段')
    return
  }
  if (firstTargetField.value === secondTargetField.value) {
    ElMessage.warning('两个拆分结果不能映射到同一字段')
    return
  }
  emit('save', currentRule.value)
  emit('update:visible', false)
}

const removeSplit = () => {
  emit('remove', props.sourceHeader)
  emit('update:visible', false)
}
</script>
