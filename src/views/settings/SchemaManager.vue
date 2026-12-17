<template>
  <div class="schema-manager">
    <el-row :gutter="20">
      <el-col :span="8">
        <SchemaTypeList
          :schemas="schemas"
          :selected-table="selectedTable"
          :loading="loading"
          @import="handleImport"
          @export="openExportDialog"
          @refresh="fetchSchemas"
          @create="openCreateDialog"
          @select="selectTable"
          @delete="deleteTable"
        />
      </el-col>

      <el-col :span="16">
        <SchemaFieldDetail
          v-model:active-tab="activeTab"
          :selected-table="selectedTable"
          :field-type-label="fieldTypeLabel"
          @edit-table="openEditTableDialog"
          @add-field="openAddFieldDialog"
          @edit-field="openEditFieldDialog"
          @remove-field="removeField"
          @rule-change="handleRuleChange"
        />
      </el-col>
    </el-row>

    <SchemaTableDialog
      :visible="showCreateDialog"
      mode="create"
      :model-value="newTableForm"
      :rules="createRules"
      :submitting="submitting"
      @update:visible="showCreateDialog = $event"
      @update:model-value="assignTableForm(newTableForm, $event)"
      @submit="createTable"
    />

    <SchemaFieldDialog
      :visible="showAddFieldDialog"
      mode="create"
      :model-value="newFieldForm"
      :rules="fieldRules"
      :submitting="submitting"
      show-alias-tip
      @update:visible="showAddFieldDialog = $event"
      @update:model-value="assignFieldForm(newFieldForm, $event)"
      @submit="addField"
    />

    <SchemaFieldDialog
      :visible="showEditFieldDialog"
      mode="edit"
      :model-value="editFieldForm"
      :rules="fieldRules"
      :submitting="submitting"
      disabled-key
      @update:visible="showEditFieldDialog = $event"
      @update:model-value="assignFieldForm(editFieldForm, $event)"
      @submit="updateField"
    />

    <SchemaTableDialog
      :visible="showEditTableDialog"
      mode="edit"
      :model-value="editTableForm"
      :rules="createRules"
      :submitting="submitting"
      @update:visible="showEditTableDialog = $event"
      @update:model-value="assignTableForm(editTableForm, $event)"
      @submit="updateTable"
    />

    <SchemaExportDialog
      v-model:visible="showExportDialog"
      v-model:check-all="checkAllExport"
      v-model:format="exportFormat"
      v-model:selection="exportSelection"
      :schemas="schemas"
      :indeterminate="isIndeterminateExport"
      @check-all-change="handleCheckAllExportChange"
      @selection-change="handleExportSelectionChange"
      @confirm="confirmExport"
    />
  </div>
</template>

<script setup lang="ts">
import SchemaExportDialog from './components/SchemaExportDialog.vue'
import SchemaFieldDialog from './components/SchemaFieldDialog.vue'
import SchemaFieldDetail from './components/SchemaFieldDetail.vue'
import SchemaTableDialog from './components/SchemaTableDialog.vue'
import SchemaTypeList from './components/SchemaTypeList.vue'
import { useSchemaManagerController } from './composables/useSchemaManagerController'

const {
  schemas,
  selectedTable,
  activeTab,
  loading,
  submitting,
  showCreateDialog,
  showAddFieldDialog,
  showEditFieldDialog,
  showEditTableDialog,
  newTableForm,
  newFieldForm,
  editFieldForm,
  editTableForm,
  createRules,
  fieldRules,
  fieldTypeLabel,
  showExportDialog,
  exportSelection,
  checkAllExport,
  isIndeterminateExport,
  exportFormat,
  handleImport,
  openExportDialog,
  handleCheckAllExportChange,
  handleExportSelectionChange,
  confirmExport,
  assignFieldForm,
  assignTableForm,
  fetchSchemas,
  selectTable,
  openCreateDialog,
  createTable,
  openAddFieldDialog,
  addField,
  openEditFieldDialog,
  updateField,
  openEditTableDialog,
  updateTable,
  removeField,
  deleteTable,
  handleRuleChange,
} = useSchemaManagerController()
</script>
