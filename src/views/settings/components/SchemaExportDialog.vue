<template>
  <el-dialog
    :model-value="visible"
    title="导出数据字典 (插件开发参考)"
    width="500px"
    @update:model-value="$emit('update:visible', $event)"
  >
    <div class="schema-export-row">
      <el-checkbox
        v-model="checkAllModel"
        :indeterminate="indeterminate"
        @change="$emit('check-all-change', $event)"
      >
        全选所有表
      </el-checkbox>
    </div>
    <div class="schema-export-row">
      <span class="schema-export-label">导出格式:</span>
      <el-radio-group v-model="formatModel">
        <el-radio label="md">Markdown 文档</el-radio>
        <el-radio label="json">JSON 配置 (可导入)</el-radio>
      </el-radio-group>
    </div>
    <el-checkbox-group v-model="selectionModel" @change="$emit('selection-change', $event)">
      <el-row>
        <el-col
          v-for="table in schemas"
          :key="table.name"
          :span="12"
          class="schema-export-table-option"
        >
          <el-checkbox :label="table.name">{{ table.display_name }} ({{ table.name }})</el-checkbox>
        </el-col>
      </el-row>
    </el-checkbox-group>
    <template #footer>
      <el-button @click="$emit('update:visible', false)">取消</el-button>
      <el-button type="primary" @click="$emit('confirm')">
        {{ format === 'json' ? '导出 JSON' : '导出 Markdown' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  visible: {
    type: Boolean,
    required: true
  },
  schemas: {
    type: Array,
    default: () => []
  },
  checkAll: {
    type: Boolean,
    default: false
  },
  indeterminate: {
    type: Boolean,
    default: false
  },
  format: {
    type: String,
    default: 'md'
  },
  selection: {
    type: Array,
    default: () => []
  }
})

const emit = defineEmits([
  'update:visible',
  'update:checkAll',
  'update:format',
  'update:selection',
  'check-all-change',
  'selection-change',
  'confirm'
])

const checkAllModel = computed({
  get: () => props.checkAll,
  set: value => emit('update:checkAll', value)
})

const formatModel = computed({
  get: () => props.format,
  set: value => emit('update:format', value)
})

const selectionModel = computed({
  get: () => props.selection,
  set: value => emit('update:selection', value)
})
</script>
