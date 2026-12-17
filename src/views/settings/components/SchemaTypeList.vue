<template>
  <el-card class="table-list-card">
    <template #header>
      <div class="card-header">
        <span>数据类型配置</span>
        <div class="header-actions">
          <el-button type="primary" link size="small" title="导入配置" @click="$emit('import')">
            <el-icon><Upload /></el-icon>
          </el-button>
          <el-button type="primary" link size="small" title="导出数据字典" @click="$emit('export')">
            <el-icon><Download /></el-icon>
          </el-button>
          <el-button type="primary" link size="small" :loading="loading" @click="$emit('refresh')">
            <el-icon><Refresh /></el-icon>
          </el-button>
          <el-button type="primary" size="small" @click="$emit('create')">
            <el-icon><Plus /></el-icon>
            新建
          </el-button>
        </div>
      </div>
    </template>

    <div v-loading="loading" class="table-list">
      <div
        v-for="table in schemas"
        :key="table.name"
        class="table-item"
        :class="{ active: selectedTable?.name === table.name }"
        @click="$emit('select', table)"
      >
        <div class="table-info">
          <el-icon class="user-icon"><Document /></el-icon>
          <div class="table-details">
            <span class="table-name">{{ table.display_name }}</span>
            <span class="table-code">{{ table.table || table.name }}</span>
          </div>
        </div>
        <div class="table-actions">
          <el-button
            v-if="!table.is_system"
            link
            type="danger"
            size="small"
            @click.stop="$emit('delete', table)"
          >
            删除
          </el-button>
          <el-tag v-else type="info" size="small" effect="plain">系统</el-tag>
        </div>
      </div>

      <el-empty v-if="schemas.length === 0" description="暂无配置" />
    </div>
  </el-card>
</template>

<script setup>
import { Document, Download, Plus, Refresh, Upload } from '@element-plus/icons-vue'

defineProps({
  schemas: {
    type: Array,
    default: () => [],
  },
  selectedTable: {
    type: Object,
    default: null,
  },
  loading: {
    type: Boolean,
    default: false,
  },
})

defineEmits(['import', 'export', 'refresh', 'create', 'select', 'delete'])
</script>
