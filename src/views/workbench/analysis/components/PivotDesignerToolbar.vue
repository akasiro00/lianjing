<template>
  <div class="designer-toolbar">
    <div class="left-tools">
      <span class="toolbar-title">📊 数据透视表</span>
      <el-divider direction="vertical" />

      <el-select
        :model-value="dataType"
        placeholder="选择数据类型"
        class="pivot-data-type-select"
        @update:model-value="$emit('data-type-change', String($event))"
      >
        <el-option label="银行流水" value="bank" />
        <el-option label="通话记录" value="call" />
        <el-option label="酒店住宿" value="hotel" />
        <el-option label="航班出发" value="flight_departure" />
        <el-option label="航班预订" value="flight_booking" />
        <el-option label="火车出行" value="train" />
      </el-select>

      <el-dropdown trigger="click" @command="$emit('config-command', String($event))">
        <el-button>
          💾 配置管理
          <el-icon class="el-icon--right"><ArrowDown /></el-icon>
        </el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="save">保存当前配置</el-dropdown-item>
            <el-dropdown-item divided>加载配置</el-dropdown-item>
            <el-dropdown-item
              v-for="cfg in savedConfigs"
              :key="cfg.id"
              :command="'load:' + cfg.id"
            >
              📄 {{ cfg.name }} ({{ cfg.dataType }})
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>

    <div class="right-tools">
      <el-button
        v-if="hasResult"
        type="success"
        plain
        size="default"
        :loading="exporting"
        @click="$emit('export')"
      >
        📥 导出 Excel
      </el-button>
      <el-button type="primary" size="default" @click="$emit('generate')">
        🔄 生成透视表
      </el-button>
      <el-divider direction="vertical" />
      <el-button
        :type="isConfigVisible ? 'primary' : 'default'"
        plain
        title="显示/隐藏字段列表"
        @click="$emit('toggle-config')"
      >
        <el-icon><Menu /></el-icon>
        字段列表
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ArrowDown, Menu } from '@element-plus/icons-vue'

defineProps<{
  dataType: string
  savedConfigs: Array<{ id?: string | number; name?: string; dataType?: string }>
  hasResult: boolean
  exporting: boolean
  isConfigVisible: boolean
}>()

defineEmits<{
  'data-type-change': [dataType: string]
  'config-command': [command: string]
  export: []
  generate: []
  'toggle-config': []
}>()
</script>
