<template>
  <el-card v-if="selectedTable" class="field-detail-card">
    <template #header>
      <div class="card-header">
        <div class="table-title">
          <span class="title">{{ selectedTable.display_name }}</span>
          <el-button link type="primary" class="schema-edit-table-btn" @click="$emit('edit-table')">
            <el-icon><Edit /></el-icon>
          </el-button>
          <code class="code">{{ selectedTable.name }}</code>
        </div>
        <el-button type="primary" size="small" @click="$emit('add-field')">
          <el-icon><Plus /></el-icon>
          添加字段
        </el-button>
      </div>
    </template>

    <div class="table-meta">
      <div class="meta-item">
        <span class="meta-label">图标:</span>
        <span class="meta-value">{{ selectedTable.icon || 'Document' }}</span>
      </div>
      <div class="meta-item">
        <span class="meta-label">对应表名:</span>
        <span class="meta-value">{{ selectedTable.table || selectedTable.name }}</span>
      </div>
      <div class="meta-item">
        <span class="meta-label">字段数:</span>
        <span class="meta-value">{{ selectedTable.fields?.length || 0 }}</span>
      </div>
    </div>

    <el-tabs v-model="activeTabModel" class="schema-tabs">
      <el-tab-pane label="字段配置" name="fields" class="full-height-tab">
        <el-table :data="selectedTable.fields" class="schema-field-table" height="100%" row-key="key">
          <el-table-column width="40">
            <template #default>
              <el-icon class="drag-handle"><Rank /></el-icon>
            </template>
          </el-table-column>
          <el-table-column prop="key" label="Key (字段名)" width="180">
            <template #default="{ row }">
              <code>{{ row.key }}</code>
            </template>
          </el-table-column>
          <el-table-column prop="label" label="标签 (显示名)" width="150" />
          <el-table-column prop="type" label="类型" width="100">
            <template #default="{ row }">
              <el-tag size="small">{{ fieldTypeLabel(row.type) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="属性" width="180">
            <template #default="{ row }">
              <el-tag v-if="row.required" size="small" type="warning" class="schema-attribute-tag">必填</el-tag>
              <el-tag v-if="row.primary" size="small" type="danger" class="schema-attribute-tag">主键</el-tag>
              <el-tag v-if="row.unique" size="small" type="success" class="schema-attribute-tag">唯一</el-tag>
              <el-tag v-if="row.sensitive" size="small" type="info">
                <el-icon><Lock /></el-icon>
                敏感
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作">
            <template #default="{ row }">
              <el-button link type="primary" size="small" @click="$emit('edit-field', row)">编辑</el-button>
              <el-button v-if="!row.is_system" link type="danger" size="small" @click="$emit('remove-field', row.key)">移除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="实体提取规则" name="rules" class="full-height-tab">
        <div class="rule-section">
          <EntityRuleEditor
            v-model="selectedTable.entityExtraction"
            :fields="selectedTable.fields"
            @change="$emit('rule-change')"
          />
        </div>
      </el-tab-pane>
    </el-tabs>
  </el-card>

  <el-empty v-else description="请从左侧选择一个类型" />
</template>

<script setup>
import { computed } from 'vue'
import { Edit, Lock, Plus, Rank } from '@element-plus/icons-vue'
import EntityRuleEditor from './EntityRuleEditor.vue'

const props = defineProps({
  selectedTable: {
    type: Object,
    default: null,
  },
  activeTab: {
    type: String,
    default: 'fields',
  },
  fieldTypeLabel: {
    type: Function,
    required: true,
  },
})

const emit = defineEmits([
  'update:activeTab',
  'edit-table',
  'add-field',
  'edit-field',
  'remove-field',
  'rule-change',
])

const activeTabModel = computed({
  get: () => props.activeTab,
  set: value => emit('update:activeTab', value),
})
</script>
