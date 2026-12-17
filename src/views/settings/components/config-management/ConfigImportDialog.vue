<template>
  <el-dialog v-model="visible" title="导入配置包" width="500px">
    <div v-if="importPackageInfo" class="p-4">
      <p class="mb-2 font-bold text-gray-700">包信息</p>
      <div class="text-sm text-gray-500 mb-4 bg-gray-50 p-2 rounded">
        <div>文件: {{ importPackageInfo.path }}</div>
        <div v-if="importPackageInfo.manifest">版本: {{ importPackageInfo.manifest.version }}</div>
        <div v-if="importPackageInfo.manifest">时间: {{ new Date(importPackageInfo.manifest.createdAt).toLocaleString() }}</div>
      </div>

      <p class="mb-2 font-bold text-gray-700">选择要导入的内容</p>
      <el-checkbox-group v-model="selectedItems" class="flex flex-col gap-2">
        <el-checkbox
          v-for="item in importItems"
          :key="item.key"
          :label="item.key"
          :disabled="!importPackageInfo.contains[item.key]"
        >
          {{ item.label }}
          <el-tag
            v-if="!importPackageInfo.contains[item.key]"
            size="small"
            type="info"
            effect="plain"
          >
            包内未包含
          </el-tag>
        </el-checkbox>
      </el-checkbox-group>

      <el-alert
        v-if="selectedItems.length > 0"
        class="mt-4"
        title="警告"
        description="导入选中项目将覆盖系统中现有同名配置，此操作不可撤销。"
        type="warning"
        show-icon
        :closable="false"
      />
    </div>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="visible = false">取消</el-button>
        <el-button
          type="warning"
          :disabled="selectedItems.length === 0"
          :loading="importing"
          @click="$emit('confirm')"
        >
          确认导入
        </el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const importItems = [
  { key: 'dataConfig', label: '数据类型定义 (DataConfig)' },
  { key: 'fieldConfig', label: '字段与图标映射 (FieldConfig)' },
  { key: 'aiTemplates', label: 'AI 提示词模板' },
  { key: 'analyzerProfiles', label: '分析方案' },
  { key: 'importTemplates', label: '导入模板' },
  { key: 'importAdapters', label: '银行流水适配器' },
]

const props = defineProps<{
  modelValue: boolean
  importPackageInfo: any
  importSelection: string[]
  importing: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'update:importSelection': [value: string[]]
  confirm: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: value => emit('update:modelValue', value)
})

const selectedItems = computed({
  get: () => props.importSelection,
  set: value => emit('update:importSelection', value)
})
</script>
