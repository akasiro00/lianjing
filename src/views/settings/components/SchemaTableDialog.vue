<template>
  <el-dialog
    :model-value="visible"
    :title="title"
    width="500px"
    @update:model-value="$emit('update:visible', $event)"
  >
    <el-form ref="formRef" :model="draft" label-width="100px" :rules="rules">
      <el-form-item label="类型Key" prop="name">
        <el-input
          v-model="draft.name"
          :disabled="isEdit"
          placeholder="如 logistics (英文唯一标识)"
        />
        <div v-if="!isEdit" class="form-tip">将作为配置文件的Key，建议使用小写字母</div>
      </el-form-item>
      <el-form-item label="显示名" prop="display_name">
        <el-input v-model="draft.display_name" placeholder="如 物流数据" />
      </el-form-item>
      <el-form-item label="图标">
        <el-input v-model="draft.icon" placeholder="ElementPlus图标名，默认 Document" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="$emit('update:visible', false)">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'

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
  submitting: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:visible', 'update:modelValue', 'submit'])
const formRef = ref(null)

const isEdit = computed(() => props.mode === 'edit')
const title = computed(() => isEdit.value ? '编辑类型信息' : '新建数据类型')

const createDraft = (value = {}) => ({
  name: value.name || '',
  display_name: value.display_name || '',
  icon: value.icon ?? ''
})

const draft = reactive(createDraft(props.modelValue))
let syncingFromParent = false

watch(
  () => props.modelValue,
  (value) => {
    syncingFromParent = true
    Object.assign(draft, createDraft(value))
    syncingFromParent = false
  },
  { deep: true }
)

watch(
  draft,
  (value) => {
    if (syncingFromParent) return
    emit('update:modelValue', createDraft(value))
  },
  { deep: true }
)

const handleSubmit = () => {
  formRef.value?.validate((valid) => {
    if (valid) emit('submit')
  })
}
</script>
