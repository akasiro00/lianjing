<template>
  <div class="template-manage-container">
    <Sidebar
      title="模版分类"
      :items="sidebarItems"
      :current-type="currentDataType"
      @select="handleTypeSelect"
    />

    <main class="template-main-content">
      <div class="template-toolbar">
        <div class="template-toolbar__heading">
          <h3>{{ currentDataType === 'bank' ? '银行导入管理' : '导入方案管理' }}</h3>
          <el-tabs
            v-if="currentDataType === 'bank'"
            v-model="activeBankView"
            class="template-view-tabs"
          >
            <el-tab-pane label="导入方案" name="templates" />
            <el-tab-pane label="适配器" name="adapters" />
          </el-tabs>
        </div>
        <el-button
          v-if="currentDataType !== 'bank' || activeBankView === 'templates'"
          plain
          size="small"
          @click="refreshList"
        >
          <el-icon><Refresh /></el-icon>
          刷新列表
        </el-button>
      </div>

      <div
        v-if="currentDataType !== 'bank' || activeBankView === 'templates'"
        class="template-list-container"
      >
        <div v-if="templates.length === 0" class="template-empty-state">
          暂无【{{ dataTypes[currentDataType] }}】类型的模版
        </div>

        <div v-else class="template-grid">
          <TemplateCard
            v-for="template in templates"
            :key="template.id"
            :template="template"
            @view="handleView"
            @edit="handleEdit"
            @copy="handleCopy"
            @delete="handleDelete"
          />
        </div>

      </div>

      <div v-else class="template-adapter-container">
        <ImportAdapterManager embedded />
      </div>

      <TemplateDetailDialog
        v-model:visible="dialogVisible"
        :template="currentTemplate"
        :rows="mappingList"
      />

      <TemplateEditDialog
        v-model:visible="editDialogVisible"
        :template="editingTemplate"
        :mode="editMode"
        :requires-sample="editingTemplate?.dataType === 'bank'"
        :sample-file-path="sampleFilePath"
        :saving="saving"
        @select-sample="selectValidationSample"
        @save="handleSaveEdit"
      />
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import Sidebar from '@/components/Sidebar.vue'
import TemplateCard from './template-manage/components/TemplateCard.vue'
import TemplateDetailDialog from './template-manage/components/TemplateDetailDialog.vue'
import TemplateEditDialog from './template-manage/components/TemplateEditDialog.vue'
import ImportAdapterManager from '../settings/ImportAdapterManager.vue'
import { useTemplateManageController } from './template-manage/composables/useTemplateManageController'

const activeBankView = ref<'templates' | 'adapters'>('templates')

const {
  dataTypes,
  currentDataType,
  dialogVisible,
  editDialogVisible,
  currentTemplate,
  editingTemplate,
  editMode,
  sampleFilePath,
  saving,
  sidebarItems,
  templates,
  mappingList,
  handleTypeSelect,
  refreshList,
  handleView,
  handleEdit,
  handleCopy,
  selectValidationSample,
  handleSaveEdit,
  handleDelete,
} = useTemplateManageController()
</script>
