<template>
  <el-dialog
    :model-value="visible"
    title="复制列数据"
    width="400px"
    append-to-body
    @update:model-value="$emit('update:visible', $event)"
  >
    <el-form :model="modelValue" label-width="80px">
      <el-form-item label="源字段">
        <el-select
          :model-value="modelValue.source"
          placeholder="请选择源字段"
          class="full-width-control"
          @update:model-value="updateSource"
        >
          <el-option
            v-for="col in columns"
            :key="col.key"
            :label="col.label"
            :value="col.key"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="目标字段">
        <el-select
          :model-value="modelValue.target"
          placeholder="请选择目标字段"
          class="full-width-control"
          @update:model-value="updateTarget"
        >
          <el-option
            v-for="col in columns"
            :key="col.key"
            :label="col.label"
            :value="col.key"
          />
        </el-select>
      </el-form-item>
      <el-alert
        title="注意：将把源字段的值复制到目标字段，仅修改允许编辑（红色边框）的目标字段"
        type="info"
        :closable="false"
        show-icon
      />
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
  modelValue: { source: string; target: string }
  columns: any[]
}>()

const emit = defineEmits(['update:visible', 'update:modelValue', 'apply'])

const updateSource = (source: string) => {
  emit('update:modelValue', { ...props.modelValue, source })
}

const updateTarget = (target: string) => {
  emit('update:modelValue', { ...props.modelValue, target })
}
</script>
