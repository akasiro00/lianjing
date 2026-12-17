<template>
  <el-dialog
    :model-value="visible"
    :title="`模板详情 - ${template?.name || ''}`"
    width="600px"
    @update:model-value="$emit('update:visible', $event)"
  >
    <div v-if="template" class="template-detail">
      <div class="template-detail__section">
        <h4>基本信息</h4>
        <div class="template-detail__info-grid">
          <div class="template-detail__info-item">
            <span class="template-detail__label">模板名称：</span>
            <span class="template-detail__value">{{ template.name }}</span>
          </div>
          <div class="template-detail__info-item">
            <span class="template-detail__label">数据类型：</span>
            <span class="template-detail__value">{{ dataTypes[template.dataType] }}</span>
          </div>
          <div class="template-detail__info-item">
            <span class="template-detail__label">模板类型：</span>
            <span class="template-detail__value">{{ template.isSystem ? '官方方案' : '用户方案' }}</span>
          </div>
          <div class="template-detail__info-item">
            <span class="template-detail__label">{{ template.adapterId ? '适配器 ID' : '字段映射' }}：</span>
            <span class="template-detail__value">{{ template.adapterId || compatibilityLabel }}</span>
          </div>
          <div v-if="template.adapterVersion" class="template-detail__info-item">
            <span class="template-detail__label">方案版本：</span>
            <span class="template-detail__value">{{ template.adapterVersion }}</span>
          </div>
        </div>
      </div>

      <div class="template-detail__section">
        <h4>字段映射规则（{{ rows.length }} 个）</h4>
        <el-table :data="rows" border class="template-detail__table">
          <el-table-column prop="source" label="原始列名" width="180" />
          <el-table-column prop="target" label="系统字段名" width="180" />
          <el-table-column prop="description" label="字段描述" />
        </el-table>
      </div>
    </div>

    <template #footer>
      <el-button @click="$emit('update:visible', false)">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { dataTypes } from '@/utils/fields'
import type { TemplateMappingRow } from '../utils/templateMappingRows'

const props = defineProps<{
  visible: boolean
  template: any | null
  rows: TemplateMappingRow[]
}>()

const compatibilityLabel = computed(() => (
  props.template?.dataType === 'bank' ? '系统预设字段' : '通用字段映射'
))

defineEmits<{
  'update:visible': [value: boolean]
}>()
</script>
