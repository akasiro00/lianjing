<template>
  <div class="entity-rule-editor">
    <div class="entity-rule-editor__header">
      <div>
        <span class="entity-rule-editor__main-title">实体提取规则</span>
        <span class="entity-rule-editor__sub-title">配置数据到人物档案的映射规则</span>
      </div>
      <el-button type="primary" size="small" icon="Plus" @click="addRule">
        新增规则
      </el-button>
    </div>

    <el-empty
      v-if="!modelValue || Object.keys(modelValue).length === 0"
      description="暂无提取规则，请点击新增"
    />

    <div v-else class="entity-rule-editor__rules">
      <el-collapse v-model="activeRuleNames">
        <el-collapse-item
          v-for="(rule, ruleKey) in modelValue"
          :key="ruleKey"
          :name="ruleKey"
        >
          <template #title>
            <div class="entity-rule-header">
              <span class="entity-rule-name">{{ ruleKey }}</span>
              <el-tag
                size="small"
                :type="rule.entityType === 'company' ? 'warning' : 'primary'"
                class="entity-rule-tag"
              >
                {{ rule.entityType === 'company' ? '企业' : '个人' }}
              </el-tag>
              <div class="entity-rule-actions" @click.stop>
                <el-button
                  type="danger"
                  link
                  size="small"
                  @click="deleteRule(ruleKey)"
                >
                  删除
                </el-button>
              </div>
            </div>
          </template>

          <EntityRuleForm
            :rule="rule"
            :fields="fields"
            :extra-key-edit="extraKeyEdit"
            @change="notifyChange"
            @add-extra-field="addExtraField(rule)"
            @remove-extra-field="removeExtraField(rule, $event)"
            @rename-extra-key="(oldKey, newKey) => renameExtraKey(rule, oldKey, newKey)"
          />
        </el-collapse-item>
      </el-collapse>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import EntityRuleForm from './entity-rule/EntityRuleForm.vue'
import { useEntityRuleEditor } from './entity-rule/useEntityRuleEditor'
import type { EntityRuleMap, SchemaFieldOption } from './entity-rule/types'

const props = withDefaults(defineProps<{
  modelValue?: EntityRuleMap
  fields?: SchemaFieldOption[]
}>(), {
  modelValue: () => ({}),
  fields: () => []
})

const emit = defineEmits<{
  'update:modelValue': [value: EntityRuleMap]
  change: []
}>()

const modelValue = computed(() => props.modelValue || {})

const {
  activeRuleNames,
  extraKeyEdit,
  notifyChange,
  addRule,
  deleteRule,
  addExtraField,
  removeExtraField,
  renameExtraKey
} = useEntityRuleEditor({
  modelValue,
  emitModel: value => emit('update:modelValue', value),
  emitChange: () => emit('change')
})
</script>
