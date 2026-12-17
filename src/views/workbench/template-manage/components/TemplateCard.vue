<template>
  <div class="template-card">
    <div class="template-card__header">
      <strong class="template-card__name">{{ template.name }}</strong>
      <span :class="['template-badge', template.isSystem ? 'template-badge--system' : 'template-badge--user']">
        {{ template.isSystem ? '官方方案' : '用户方案' }}
      </span>
    </div>

    <div class="template-card__body">
      <div class="template-card__info">包含字段数: <b>{{ fieldCount }}</b></div>
      <div class="template-card__info">
        {{ template.adapterId ? '适配器' : '字段映射' }}: <b>{{ template.adapterId || compatibilityLabel }}</b>
      </div>
      <div v-if="template.adapterVersion" class="template-card__info">
        版本: <b>{{ template.adapterVersion }}</b>
      </div>
      <div class="template-card__example" :title="mappingKeys.join(', ')">
        示例: {{ mappingKeys.slice(0, 3).join(', ') }}...
      </div>
    </div>

    <div class="template-card__footer">
      <el-button size="small" plain type="primary" @click="$emit('view', template)">
        查看详情
      </el-button>
      <el-button
        v-if="template.isSystem"
        size="small"
        plain
        @click="$emit('copy', template)"
      >
        复制
      </el-button>
      <el-button
        v-else
        size="small"
        plain
        @click="$emit('edit', template)"
      >
        编辑
      </el-button>
      <el-button
        v-if="!template.isSystem"
        size="small"
        plain
        type="danger"
        @click="$emit('delete', template)"
      >
        删除模版
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { isHeaderToFieldTemplate } from '@/utils/templates/templateIds'
import { countTemplateFields } from '../utils/templateMappingRows'

const props = defineProps<{
  template: any
}>()

defineEmits<{
  view: [template: any]
  edit: [template: any]
  copy: [template: any]
  delete: [template: any]
}>()

const mappingKeys = computed(() => {
  const mappings = props.template?.mappings || {}
  if (isHeaderToFieldTemplate(props.template)) return Object.keys(mappings)

  return Object.values(mappings)
    .flatMap((value: any) => (Array.isArray(value) ? value : [value]))
    .map(value => String(value))
})
const fieldCount = computed(() => countTemplateFields(props.template))
const compatibilityLabel = computed(() => (
  props.template?.dataType === 'bank' ? '系统预设字段' : '通用字段映射'
))
</script>
