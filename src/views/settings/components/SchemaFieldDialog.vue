<template>
  <el-dialog
    :model-value="visible"
    :title="title"
    width="400px"
    @update:model-value="$emit('update:visible', $event)"
  >
    <SchemaFieldForm
      ref="formRef"
      :model-value="modelValue"
      :rules="rules"
      :disabled-key="disabledKey"
      :show-alias-tip="showAliasTip"
      @update:model-value="$emit('update:modelValue', $event)"
    />
    <template #footer>
      <el-button @click="$emit('update:visible', false)">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, ref } from 'vue'
import SchemaFieldForm from './SchemaFieldForm.vue'

const props = defineProps({
  visible: {
    type: Boolean,
    required: true
  },
  mode: {
    type: String,
    default: 'create'
  },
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
  },
  submitting: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:visible', 'update:modelValue', 'submit'])
const formRef = ref(null)

const title = computed(() => props.mode === 'edit' ? '编辑字段' : '添加字段')

const handleSubmit = () => {
  formRef.value?.validate((valid) => {
    if (valid) emit('submit')
  })
}
</script>
