import { ElMessage, ElMessageBox } from 'element-plus'
import type { Ref } from 'vue'

import {
  createSchemaTypeDefinition,
  deleteSchemaTypeDefinition,
  getErrorMessage,
  saveSchemaTypeDefinition,
} from '../utils/schemaManagerPersistence'
import type { SchemaTableFormModel } from './useSchemaManagerForms'
import type { FetchSchemas, RefreshSelectedTable } from './schemaManagerMutationTypes'

interface UseSchemaManagerTableMutationsOptions {
  schemas: Ref<any[]>
  selectedTable: Ref<any | null>
  submitting: Ref<boolean>
  newTableForm: SchemaTableFormModel
  editTableForm: SchemaTableFormModel
  showCreateDialog: Ref<boolean>
  showEditTableDialog: Ref<boolean>
  fetchSchemas: FetchSchemas
  refreshSelectedTable: RefreshSelectedTable
}

export function useSchemaManagerTableMutations({
  schemas,
  selectedTable,
  submitting,
  newTableForm,
  editTableForm,
  showCreateDialog,
  showEditTableDialog,
  fetchSchemas,
  refreshSelectedTable,
}: UseSchemaManagerTableMutationsOptions) {
  async function createTable() {
    submitting.value = true
    try {
      if (schemas.value.find(schema => schema.name === newTableForm.name)) {
        throw new Error('类型 Key 已存在，请使用其他名称')
      }

      await createSchemaTypeDefinition(newTableForm)
      ElMessage.success('类型已创建')
      showCreateDialog.value = false
      await fetchSchemas()
    } catch (error) {
      ElMessage.error(`创建失败: ${getErrorMessage(error)}`)
    } finally {
      submitting.value = false
    }
  }

  async function updateTable() {
    if (!selectedTable.value) return

    submitting.value = true
    try {
      await saveSchemaTypeDefinition(selectedTable.value, {
        label: editTableForm.display_name,
        icon: editTableForm.icon,
      })

      ElMessage.success('配置更新成功')
      showEditTableDialog.value = false
      await refreshSelectedTable()
    } catch (error) {
      ElMessage.error(`更新失败: ${getErrorMessage(error)}`)
    } finally {
      submitting.value = false
    }
  }

  async function deleteTable(table: any) {
    try {
      await ElMessageBox.confirm(
        `确定要删除数据类型 "${table.display_name}" (${table.name}) 吗？这将从配置文件中移除定义。`,
        '确认删除',
        {
          type: 'warning',
          confirmButtonText: '删除配置',
          cancelButtonText: '取消',
        },
      )

      await deleteSchemaTypeDefinition(table.name)
      ElMessage.success('类型已删除')
      if (selectedTable.value?.name === table.name) selectedTable.value = null
      await fetchSchemas()
    } catch (error) {
      if (error !== 'cancel' && error !== 'close') {
        ElMessage.error(`删除失败: ${getErrorMessage(error)}`)
      }
    }
  }

  return {
    createTable,
    updateTable,
    deleteTable,
  }
}
