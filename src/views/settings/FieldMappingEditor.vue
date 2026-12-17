<template>
  <div class="field-mapping-editor">
    <el-card shadow="never">
      <template #header>
        <FieldMappingHeader
          :saving="saving"
          @reset="resetConfig"
          @refresh="refresh"
          @save="save"
        />
      </template>

      <el-tabs v-model="activeTab">
        <el-tab-pane label="字段名称映射" name="fields">
          <FieldMappingFieldsTab
            v-model:search-query="searchQuery"
            :fields="filteredFields"
            :is-system-field="isSystemField"
            @update-field="updateFieldValue"
            @add-field="addField"
            @remove-field="removeField"
          />
        </el-tab-pane>

        <el-tab-pane label="图标映射" name="icons">
          <IconMappingTab
            :icon-map="iconMapLocal"
            :is-system-icon="isSystemIcon"
            @update-icon="updateIcon"
            @add-icon="addIcon"
            @remove-icon="removeIcon"
          />
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <AddFieldMappingDialog
      v-model="addDialogVisible"
      v-model:field-key="newField.key"
      v-model:field-value="newField.value"
      @confirm="confirmAddField"
    />
  </div>
</template>

<script setup lang="ts">
import AddFieldMappingDialog from './components/field-mapping/AddFieldMappingDialog.vue'
import FieldMappingFieldsTab from './components/field-mapping/FieldMappingFieldsTab.vue'
import FieldMappingHeader from './components/field-mapping/FieldMappingHeader.vue'
import IconMappingTab from './components/field-mapping/IconMappingTab.vue'
import { useFieldMappingEditor } from './components/field-mapping/useFieldMappingEditor'

const {
  activeTab,
  saving,
  searchQuery,
  filteredFields,
  iconMapLocal,
  addDialogVisible,
  newField,
  isSystemField,
  isSystemIcon,
  save,
  refresh,
  resetConfig,
  addField,
  confirmAddField,
  removeField,
  updateFieldValue,
  updateIcon,
  addIcon,
  removeIcon
} = useFieldMappingEditor()
</script>
