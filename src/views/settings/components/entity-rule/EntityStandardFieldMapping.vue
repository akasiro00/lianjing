<template>
  <div class="entity-mapping-grid">
    <div
      v-for="field in standardFields"
      :key="field.key"
      class="entity-mapping-row"
    >
      <div class="entity-field-label">
        {{ field.label }}
        <span class="entity-field-key">({{ field.key }})</span>
      </div>
      <div class="entity-field-source">
        <el-select
          v-model="rule[field.key]"
          multiple
          filterable
          allow-create
          default-first-option
          placeholder="选择源字段 (支持多选优先级)"
          class="entity-rule-full-width"
          @change="$emit('change')"
        >
          <el-option
            v-for="fieldOption in fields"
            :key="fieldOption.key"
            :label="`${fieldOption.label} (${fieldOption.key})`"
            :value="fieldOption.key"
          />
        </el-select>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { EntityExtractionRule, SchemaFieldOption, StandardEntityField } from './types'

defineProps<{
  rule: EntityExtractionRule
  fields: SchemaFieldOption[]
  standardFields: StandardEntityField[]
}>()

defineEmits<{
  change: []
}>()
</script>
