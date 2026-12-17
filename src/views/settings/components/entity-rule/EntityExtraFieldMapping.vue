<template>
  <div class="entity-extra-mapping">
    <div
      v-for="(_cols, extraKey) in rule.extra || {}"
      :key="extraKey"
      class="entity-extra-row"
    >
      <el-input
        v-model="extraKeyEdit[extraKey]"
        placeholder="扩展属性名 (如: 备注)"
        class="entity-extra-key-input"
        @change="$emit('rename-extra-key', extraKey, String($event || ''))"
      />
      <span class="entity-mapping-arrow">←</span>
      <el-select
        v-model="rule.extra![extraKey]"
        multiple
        filterable
        allow-create
        placeholder="源字段"
        class="entity-extra-source-select"
        @change="$emit('change')"
      >
        <el-option
          v-for="fieldOption in fields"
          :key="fieldOption.key"
          :label="`${fieldOption.label} (${fieldOption.key})`"
          :value="fieldOption.key"
        />
      </el-select>
      <el-button
        type="danger"
        link
        icon="Delete"
        @click="$emit('remove-extra-field', extraKey)"
      />
    </div>
    <el-button
      type="primary"
      link
      icon="Plus"
      size="small"
      @click="$emit('add-extra-field')"
    >
      添加扩展映射
    </el-button>
  </div>
</template>

<script setup lang="ts">
import type { EntityExtractionRule, SchemaFieldOption } from './types'

defineProps<{
  rule: EntityExtractionRule
  fields: SchemaFieldOption[]
  extraKeyEdit: Record<string, string>
}>()

defineEmits<{
  change: []
  'add-extra-field': []
  'remove-extra-field': [key: string | number]
  'rename-extra-key': [oldKey: string | number, newKey: string]
}>()
</script>
