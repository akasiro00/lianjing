<template>
  <el-dialog
    :model-value="modelValue"
    title="新增字段映射"
    width="400px"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <el-form label-position="top">
      <el-form-item label="字段 Key (数据库字段名)">
        <el-input
          :model-value="fieldKey"
          placeholder="例如: transaction_amount"
          @update:model-value="$emit('update:fieldKey', String($event))"
        />
      </el-form-item>
      <el-form-item label="显示名称 (中文)">
        <el-input
          :model-value="fieldValue"
          placeholder="例如: 交易金额"
          @update:model-value="$emit('update:fieldValue', String($event))"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="$emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" @click="$emit('confirm')">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineProps<{
  modelValue: boolean
  fieldKey: string
  fieldValue: string
}>()

defineEmits<{
  'update:modelValue': [value: boolean]
  'update:fieldKey': [value: string]
  'update:fieldValue': [value: string]
  confirm: []
}>()
</script>
