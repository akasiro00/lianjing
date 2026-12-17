import { ElMessage, ElMessageBox } from 'element-plus'
import type { Ref } from 'vue'

import { toSchemaField, type SchemaFieldFormModel } from '../utils/schemaManagerUtils'
import {
  getErrorMessage,
  saveSchemaTypeDefinition,
} from '../utils/schemaManagerPersistence'
import type { RefreshSelectedTable } from './schemaManagerMutationTypes'

interface UseSchemaManagerFieldMutationsOptions {
  selectedTable: Ref<any | null>
  submitting: Ref<boolean>
  newFieldForm: SchemaFieldFormModel
  editFieldForm: SchemaFieldFormModel
  showAddFieldDialog: Ref<boolean>
  showEditFieldDialog: Ref<boolean>
  refreshSelectedTable: RefreshSelectedTable
}

export function useSchemaManagerFieldMutations({
  selectedTable,
  submitting,
  newFieldForm,
  editFieldForm,
  showAddFieldDialog,
  showEditFieldDialog,
  refreshSelectedTable,
}: UseSchemaManagerFieldMutationsOptions) {
  async function addField() {
    if (!selectedTable.value) return

    submitting.value = true
    try {
      const newField = toSchemaField(newFieldForm)
      const currentFields = [...(selectedTable.value.fields || [])]

      if (currentFields.find(field => field.key === newField.key)) {
        throw new Error('字段 Key 已存在')
      }

      currentFields.push(newField)
      await saveSchemaTypeDefinition(selectedTable.value, { fields: currentFields })

      ElMessage.success('字段已添加')
      showAddFieldDialog.value = false
      await refreshSelectedTable()
    } catch (error) {
      ElMessage.error(`添加失败: ${getErrorMessage(error)}`)
    } finally {
      submitting.value = false
    }
  }

  async function updateField() {
    if (!selectedTable.value) return

    submitting.value = true
    try {
      const currentFields = [...(selectedTable.value.fields || [])]
      const index = currentFields.findIndex(field => field.key === editFieldForm.key)

      if (index === -1) throw new Error('找不到字段')

      currentFields[index] = toSchemaField(editFieldForm)
      await saveSchemaTypeDefinition(selectedTable.value, { fields: currentFields })

      ElMessage.success('字段更新成功')
      showEditFieldDialog.value = false
      await refreshSelectedTable()
    } catch (error) {
      ElMessage.error(`更新失败: ${getErrorMessage(error)}`)
    } finally {
      submitting.value = false
    }
  }

  async function removeField(fieldKey: string) {
    if (!selectedTable.value) return

    try {
      await ElMessageBox.confirm(`确定要移除字段 "${fieldKey}" 吗？此操作将修改配置文件。`, '确认', {
        type: 'warning',
      })

      const currentFields = (selectedTable.value.fields || []).filter((field: any) => field.key !== fieldKey)
      await saveSchemaTypeDefinition(selectedTable.value, { fields: currentFields })

      ElMessage.success('字段已移除')
      await refreshSelectedTable()
    } catch (error) {
      if (error !== 'cancel' && error !== 'close') {
        ElMessage.error(`移除失败: ${getErrorMessage(error)}`)
      }
    }
  }

  return {
    addField,
    updateField,
    removeField,
  }
}
