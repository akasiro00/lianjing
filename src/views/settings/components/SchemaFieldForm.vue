<template>
  <el-form ref="formRef" :model="draft" label-width="100px" :rules="rules">
    <el-form-item label="字段Key" prop="key">
      <el-input v-model="draft.key" :disabled="disabledKey" placeholder="如: amount (英文)" />
    </el-form-item>
    <el-form-item label="标签" prop="label">
      <el-input v-model="draft.label" placeholder="如: 金额" />
    </el-form-item>
    <el-form-item label="类型" prop="type">
      <el-select v-model="draft.type" style="width: 100%">
        <el-option
          v-for="type in fieldTypes"
          :key="type.value"
          :label="type.label"
          :value="type.value"
        />
      </el-select>
    </el-form-item>
    <el-form-item label="别名Aliases">
      <el-select
        v-model="draft.aliases"
        multiple
        filterable
        allow-create
        default-first-option
        :save-when-blur="false"
        placeholder="输入别名后回车 (如: USER_ID)"
        style="width: 100%"
      />
      <div v-if="showAliasTip" class="form-tip">支持多个别名，导入时将自动匹配</div>
    </el-form-item>
    <el-form-item label="属性">
      <el-checkbox v-model="draft.required">必填</el-checkbox>
      <el-checkbox v-model="draft.unique">唯一(Hash)</el-checkbox>
      <el-checkbox v-model="draft.primary">主键权重</el-checkbox>
    </el-form-item>
  </el-form>
</template>

<script setup>
import { reactive, ref, watch } from 'vue'
import {
  areSchemaFieldFormsEqual,
  assignSchemaFieldFormIfChanged,
  normalizeSchemaFieldForm
} from '../utils/schemaManagerUtils'

const props = defineProps({
  modelValue: {
    type: Object,
    required: true
  },
  rules: {
    type: Object,
    default: () => ({})
  },
  disabledKey: {
    type: Boolean,
    default: false
  },
  showAliasTip: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:modelValue'])
const formRef = ref(null)

const fieldTypes = [
  { label: '文本', value: 'string' },
  { label: '整数', value: 'integer' },
  { label: '浮点', value: 'float' },
  { label: '日期时间', value: 'datetime' },
  { label: '布尔', value: 'boolean' }
]

const createDraft = (value = {}) => normalizeSchemaFieldForm(value)

const draft = reactive(createDraft(props.modelValue))
let syncingFromParent = false

watch(
  () => props.modelValue,
  (value) => {
    syncingFromParent = true
    assignSchemaFieldFormIfChanged(draft, value)
    syncingFromParent = false
  },
  { deep: true }
)

watch(
  draft,
  (value) => {
    if (syncingFromParent) return
    const normalized = createDraft(value)
    if (areSchemaFieldFormsEqual(normalized, props.modelValue)) return
    emit('update:modelValue', normalized)
  },
  { deep: true }
)

const validate = (callback) => formRef.value?.validate(callback)
const clearValidate = () => formRef.value?.clearValidate()

defineExpose({
  validate,
  clearValidate
})
</script>
