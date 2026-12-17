/**
 * @file PivotTableDesigner.vue
 * @description 数据透视表设计器主容器。
 * @author xq
 * @date 2026-03-31
 */

<template>
  <div class="pivot-designer">
    <PivotDesignerToolbar
      :data-type="config.dataType"
      :saved-configs="savedConfigs"
      :has-result="Boolean(pivotResult)"
      :exporting="exporting"
      :is-config-visible="isConfigVisible"
      @data-type-change="handleDataTypeChange"
      @config-command="handleConfigCommand"
      @export="exportPivot"
      @generate="generatePivot"
      @toggle-config="isConfigVisible = !isConfigVisible"
    />

    <div class="designer-content">
      <div class="result-panel">
        <div class="panel-section result-section">
          <div class="section-header">
            <el-icon><DataBoard /></el-icon>
            <span>透视结果</span>
            <span v-if="pivotResult" class="result-meta">
              {{ pivotResult.meta.rowCount }} 行 × {{ pivotResult.meta.colCount }} 列
              | {{ pivotResult.meta.rawDataCount }} 条原始数据
              | {{ pivotResult.meta.totalTime }}ms
            </span>
          </div>
          <div class="result-content">
            <PivotResultTable
              v-if="pivotResult"
              :result="pivotResult"
              :available-fields="availableFields"
              @drilldown="handleDrilldown"
              @filter-change="updateFilter"
            />
            <el-empty
              v-else
              description="请在右侧配置字段后点击'生成透视表'按钮"
              :image-size="100"
            >
              <template #image>
                <el-icon :size="80" color="#409eff"><DataBoard /></el-icon>
              </template>
            </el-empty>
          </div>
        </div>
      </div>

      <transition name="sidebar">
        <div v-show="isConfigVisible" class="config-sidebar">
          <PivotConfigPanel
            :config="config"
            :available-fields="availableFields"
            @add-field="addField"
            @remove-field="removeField"
            @update-value="updateValueField"
          />
        </div>
      </transition>
    </div>

    <PivotDrilldownModal
      v-model:visible="drilldownVisible"
      :data="drilldownData"
      :title="drilldownTitle"
      :case-id="currentCaseId"
      :data-type="config.dataType"
    />

    <el-dialog
      v-model="saveConfigVisible"
      title="保存配置"
      width="400px"
      @confirm="confirmSaveConfig"
    >
      <el-input
        v-model="saveConfigName"
        placeholder="请输入配置名称"
        @keydown.enter="confirmSaveConfig"
      >
        <template #prepend>配置名称</template>
      </el-input>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { DataBoard } from '@element-plus/icons-vue'
import { usePivotTable } from '@/composables/usePivotTable'
import PivotConfigPanel from './PivotConfigPanel.vue'
import PivotDesignerToolbar from './components/PivotDesignerToolbar.vue'
import PivotDrilldownModal from './PivotDrilldownModal.vue'
import PivotResultTable from './PivotResultTable.vue'

const {
  pivotResult,
  availableFields,
  savedConfigs,
  config,
  drilldownVisible,
  drilldownData,
  drilldownTitle,
  isConfigVisible,
  currentCaseId,
  fetchFields,
  generatePivot,
  handleDrilldown,
  saveConfig,
  fetchConfigs,
  loadConfig,
  addField,
  removeField,
  updateValueField,
  updateFilter,
} = usePivotTable()

const exporting = ref(false)
const saveConfigVisible = ref(false)
const saveConfigName = ref('')

const exportPivot = async () => {
  if (!pivotResult.value) {
    ElMessage.warning('请先生成透视表')
    return
  }

  exporting.value = true
  try {
    const filePath = await window.electronAPI.file.selectSaveFile({
      title: '导出透视表',
      defaultPath: `pivot_${config.value.dataType}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      filters: [{ name: 'Excel 文件', extensions: ['xlsx'] }],
    })

    if (!filePath) return

    // 快路径：凭 taskId 引用主进程缓存的结果，免去大结果整体经 IPC 序列化；
    // 缓存过期（任务表 TTL）时回退到携带完整结果的旧路径
    const taskId = pivotResult.value?.meta?.taskId
    let res = taskId
      ? await window.electronAPI.pivot.export({ filePath, taskId })
      : { success: false, message: '导出结果已过期' }
    if (!res.success && String(res.message || '').includes('已过期')) {
      res = await window.electronAPI.pivot.export({
        filePath,
        result: JSON.parse(JSON.stringify(pivotResult.value)),
      })
    }

    if (res.success) {
      ElMessage.success(`导出成功！\n文件已保存：${filePath}`)
    } else {
      ElMessage.error('导出失败：' + res.message)
    }
  } catch (error: any) {
    ElMessage.error('导出失败：' + error.message)
  } finally {
    exporting.value = false
  }
}

const handleConfigCommand = async (command: string) => {
  if (command === 'save') {
    saveConfigName.value = ''
    saveConfigVisible.value = true
  } else if (command.startsWith('load:')) {
    const configId = command.split(':')[1]
    await loadConfig(configId)
  }
}

const confirmSaveConfig = async () => {
  if (!saveConfigName.value.trim()) {
    ElMessage.warning('请输入配置名称')
    return
  }
  await saveConfig(saveConfigName.value.trim())
  saveConfigVisible.value = false
}

const handleDataTypeChange = async (dataType: string) => {
  config.value.dataType = dataType
  config.value.rowFields = []
  config.value.columnFields = []
  config.value.valueFields = []
  config.value.filterFields = []
  pivotResult.value = null
  await fetchFields(dataType)
}

onMounted(() => {
  if (config.value.dataType) {
    fetchFields(config.value.dataType)
    fetchConfigs()
  }
})
</script>
