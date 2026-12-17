<template>
  <div class="mapping-toolbar">
    <div class="template-info">
      <span>选择模板: </span>
      <el-select
        :model-value="group.selectedTemplateId"
        placeholder="请选择模板"
        clearable
        class="mapping-template-select"
        @update:model-value="$emit('template-change', $event)"
      >
        <el-option
          v-for="tpl in availableTemplates"
          :key="tpl.id"
          :label="tpl.name"
          :value="tpl.id"
        >
          <span>{{ tpl.name }}</span>
          <el-tag v-if="tpl.isSystem" type="primary" size="small" class="mapping-option-tag">系统</el-tag>
          <el-tag v-else type="success" size="small" class="mapping-option-tag">自定义</el-tag>
        </el-option>
      </el-select>
      <el-tag v-if="group.matchScore" type="info" size="small" class="mapping-score-tag">
        匹配度 {{ group.matchScore }}%
      </el-tag>
    </div>
    <div class="mapping-actions">
      <el-button @click="$emit('add-column')">
        <el-icon><Plus /></el-icon>
        新增列
      </el-button>
      <el-button @click="$emit('validate')">
        <el-icon><Check /></el-icon>
        校对数据
      </el-button>
      <el-button
        type="primary"
        :disabled="!isValid || importing"
        :loading="importing"
        @click="$emit('import-group')"
      >
        <el-icon><Upload /></el-icon>
        导入本组
      </el-button>
      <el-button :disabled="!isValid" @click="$emit('save-template')">
        <el-icon><Collection /></el-icon>
        {{ group.dataType === 'bank' ? '另存适配方案' : '保存模板' }}
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Check, Collection, Plus, Upload } from '@element-plus/icons-vue'

interface Template {
  id: string
  name: string
  isSystem: boolean
}

defineProps<{
  group: Record<string, any>
  availableTemplates: Template[]
  isValid: boolean
  importing: boolean
}>()

defineEmits<{
  (e: 'template-change', templateId: string): void
  (e: 'add-column'): void
  (e: 'validate'): void
  (e: 'import-group'): void
  (e: 'save-template'): void
}>()
</script>
