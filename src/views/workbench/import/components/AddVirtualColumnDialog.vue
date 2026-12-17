<template>
  <el-dialog
    :model-value="visible"
    title="新增虚拟列"
    width="400px"
    append-to-body
    @update:model-value="$emit('update:visible', $event)"
  >
    <el-form :model="form" label-width="80px">
      <el-form-item label="列名称">
        <el-input v-model="form.name" placeholder="请输入列名" />
      </el-form-item>
      <el-form-item label="默认值">
        <el-input v-model="form.defaultValue" placeholder="请输入默认填充值" />
      </el-form-item>
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="$emit('update:visible', false)">取消</el-button>
        <el-button type="primary" @click="handleConfirm">确定</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import { ElMessage } from 'element-plus'

const props = defineProps<{
  visible: boolean
  existingHeaders: string[]
}>()

const emit = defineEmits<{
  (e: 'update:visible', visible: boolean): void
  (e: 'add', name: string, defaultValue: string): void
}>()

const form = reactive({
  name: '',
  defaultValue: ''
})

const resetForm = () => {
  form.name = ''
  form.defaultValue = ''
}

const handleConfirm = () => {
  if (!form.name) {
    ElMessage.warning('请输入列名称')
    return
  }

  if (props.existingHeaders.includes(form.name)) {
    ElMessage.warning('列名已存在')
    return
  }

  emit('add', form.name, form.defaultValue)
  emit('update:visible', false)
  resetForm()
}
</script>
