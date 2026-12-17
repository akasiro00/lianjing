<template>
  <WorkbenchSidebar
    v-model="activeModel"
    :items="sidebarItems"
    class="analysis-sidebar"
  >
    <template #system>
      <div class="analysis-tools-section">
        <button
          v-for="plugin in systemTools"
          :key="plugin.id"
          type="button"
          class="analysis-tool-card"
          :class="{ active: activeView === plugin.id }"
          @click="$emit('select-plugin', plugin)"
        >
          <el-icon class="analysis-tool-icon">
            <component :is="resolveToolIcon(plugin.icon)" />
          </el-icon>
          <span class="analysis-tool-name">{{ plugin.name }}</span>
        </button>
      </div>
    </template>

    <template #user>
      <div class="analysis-objects-section">
        <div class="analysis-entity-list-wrapper">
          <div class="analysis-entity-list">
            <div
              v-for="plugin in userPlugins"
              :key="plugin.id"
              class="analysis-entity-item"
              :class="{ active: activeView === plugin.id }"
              @click="$emit('select-plugin', plugin)"
            >
              <span class="analysis-entity-name">{{ plugin.name }}</span>
              <div class="analysis-entity-actions">
                <el-button
                  link
                  type="primary"
                  size="small"
                  title="导出算法包"
                  class="analysis-export-btn"
                  @click.stop="handleExportPlugin(plugin)"
                >
                  导出
                </el-button>
                <el-button
                  v-if="plugin.deletable !== false && !plugin.isExample"
                  link
                  type="danger"
                  size="small"
                  title="卸载算法"
                  class="analysis-delete-btn"
                  @click.stop="handleDeletePlugin(plugin)"
                >
                  <el-icon><Delete /></el-icon>
                </el-button>
                <el-tag v-else size="small" type="info">示例</el-tag>
              </div>
            </div>

            <div class="analysis-entity-item analysis-add-item" @click="$emit('import')">
              <el-icon class="analysis-add-icon"><Plus /></el-icon>
              <span>导入新算法</span>
            </div>
          </div>
        </div>
      </div>
    </template>
  </WorkbenchSidebar>
</template>

<script setup lang="ts">
import { toRef } from 'vue'
import { ElButton, ElIcon, ElTag } from 'element-plus'
import { Delete, Plus } from '@element-plus/icons-vue'
import WorkbenchSidebar from '@/components/workbench/WorkbenchSidebar.vue'
import { useAnalysisPluginActions } from './composables/useAnalysisPluginActions'
import { useAnalysisSidebarPlugins } from './composables/useAnalysisSidebarPlugins'

const props = withDefaults(defineProps<{
  activeView: string
  allPlugins?: any[]
}>(), {
  allPlugins: () => [],
})

const emit = defineEmits<{
  'update:activeView': [value: string]
  'select-plugin': [plugin: any]
  import: []
  refresh: []
}>()

const {
  activeModel,
  resolveToolIcon,
  systemTools,
  userPlugins,
  sidebarItems,
} = useAnalysisSidebarPlugins(toRef(props, 'allPlugins'))

const {
  handleExportPlugin,
  handleDeletePlugin,
} = useAnalysisPluginActions({
  onRefresh: () => emit('refresh'),
})
</script>
