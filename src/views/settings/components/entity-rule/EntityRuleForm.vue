<template>
  <div class="entity-rule-form">
    <el-form label-position="top" size="small">
      <el-row :gutter="20">
        <el-col :span="12">
          <el-form-item label="实体类型">
            <el-select
              v-model="rule.entityType"
              class="entity-rule-full-width"
              @change="$emit('change')"
            >
              <el-option label="个人 (Person)" value="person" />
              <el-option label="企业 (Company)" value="company" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="必填字段 (满足其一即可提取)">
            <el-select
              v-model="rule.required"
              multiple
              placeholder="选择必填字段"
              class="entity-rule-full-width"
              @change="$emit('change')"
            >
              <el-option
                v-for="field in requiredFields"
                :key="field.value"
                :label="field.label"
                :value="field.value"
              />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">
        字段映射 (Profile Field &lt;- Source Column)
      </el-divider>

      <EntityStandardFieldMapping
        :rule="rule"
        :fields="fields"
        :standard-fields="standardFields"
        @change="$emit('change')"
      />

      <el-divider content-position="left">扩展信息映射 (Extra Data)</el-divider>

      <EntityExtraFieldMapping
        :rule="rule"
        :fields="fields"
        :extra-key-edit="extraKeyEdit"
        @change="$emit('change')"
        @add-extra-field="$emit('add-extra-field')"
        @remove-extra-field="$emit('remove-extra-field', $event)"
        @rename-extra-key="(oldKey, newKey) => $emit('rename-extra-key', oldKey, newKey)"
      />
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { REQUIRED_ENTITY_FIELDS, STANDARD_ENTITY_FIELDS } from './entityRuleFields'
import EntityExtraFieldMapping from './EntityExtraFieldMapping.vue'
import EntityStandardFieldMapping from './EntityStandardFieldMapping.vue'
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

const standardFields = STANDARD_ENTITY_FIELDS
const requiredFields = REQUIRED_ENTITY_FIELDS
</script>
