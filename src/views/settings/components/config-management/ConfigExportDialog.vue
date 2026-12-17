<template>
  <el-dialog v-model="visible" title="选择导出内容" width="500px">
    <div class="p-4">
      <p class="mb-4 text-gray-600">请选择要导出到配置包的项目：</p>
      <el-checkbox-group v-model="selectedOptions" class="flex flex-col gap-2">
        <el-checkbox label="dataConfig">数据类型定义 (DataConfig) - 表结构</el-checkbox>
        <el-checkbox label="fieldConfig">字段与图标映射 (FieldConfig)</el-checkbox>
        <el-checkbox label="aiTemplates">AI 提示词模板 (AI Templates)</el-checkbox>
        <el-checkbox label="analyzerProfiles">分析方案 (Analyzer Profiles)</el-checkbox>
        <el-checkbox label="importTemplates">导入模板 (Import Templates)</el-checkbox>
        <el-checkbox label="importAdapters">银行流水适配器 (Import Adapters)</el-checkbox>
      </el-checkbox-group>
      <el-alert
        v-if="selectedOptions.includes('importTemplates')"
        class="mt-4"
        title="导入模板将自动连带导出已安装的用户适配器"
        type="info"
        :closable="false"
        show-icon
      />
    </div>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="exporting" @click="$emit('confirm')">确认导出</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  modelValue: boolean
  exportOptions: string[]
  exporting: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'update:exportOptions': [value: string[]]
  confirm: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: value => emit('update:modelValue', value)
})

const selectedOptions = computed({
  get: () => props.exportOptions,
  set: value => emit('update:exportOptions', value)
})
</script>
