<template>
  <el-dialog
    :model-value="visible"
    title="批量修改"
    width="400px"
    append-to-body
    @update:model-value="$emit('update:visible', $event)"
  >
    <el-form :model="modelValue" label-width="80px">
      <el-form-item label="修改字段">
        <el-select
          :model-value="modelValue.field"
          placeholder="请选择字段"
          class="full-width-control"
          @update:model-value="updateField"
        >
          <el-option
            v-for="col in columns"
            :key="col.key"
            :label="col.label"
            :value="col.key"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="修改为">
        <el-input
          :model-value="modelValue.value"
          placeholder="请输入新值"
          @update:model-value="updateValue"
        />
      </el-form-item>
      <el-alert title="注意：仅会修改当前允许编辑（红色边框）的字段" type="info" :closable="false" show-icon />
    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="$emit('update:visible', false)">取消</el-button>
        <el-button type="primary" @click="$emit('apply')">应用</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
const props = defineProps<{
  visible: boolean
  modelValue: { field: string; value: string }
  columns: any[]
}>()

const emit = defineEmits(['update:visible', 'update:modelValue', 'apply'])

const updateField = (field: string) => {
  emit('update:modelValue', { ...props.modelValue, field })
}

const updateValue = (value: string) => {
  emit('update:modelValue', { ...props.modelValue, value })
}
</script>
