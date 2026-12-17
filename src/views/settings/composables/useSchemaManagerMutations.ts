import { ElMessage } from 'element-plus'

import {
  fetchSchemaDefinitions,
  getErrorMessage,
  saveSchemaTypeDefinition
} from '../utils/schemaManagerPersistence'
import type { UseSchemaManagerMutationsOptions } from './schemaManagerMutationTypes'
import { useSchemaManagerFieldMutations } from './useSchemaManagerFieldMutations'
import { useSchemaManagerTableMutations } from './useSchemaManagerTableMutations'

export function useSchemaManagerMutations({
  schemas,
  selectedTable,
  loading,
  submitting,
  newTableForm,
  newFieldForm,
  editFieldForm,
  editTableForm,
  showCreateDialog,
  showAddFieldDialog,
  showEditFieldDialog,
  showEditTableDialog,
}: UseSchemaManagerMutationsOptions) {
  const selectTable = (table: any) => {
    selectedTable.value = table
  }

  async function fetchSchemas() {
    loading.value = true
    try {
      schemas.value = await fetchSchemaDefinitions()
    } catch (error) {
      ElMessage.error(`加载配置失败: ${getErrorMessage(error)}`)
    } finally {
      loading.value = false
    }
  }

  async function refreshSelectedTable(tableName = selectedTable.value?.name) {
    await fetchSchemas()
    if (!tableName) return

    const updatedTable = schemas.value.find(table => table.name === tableName)
    if (updatedTable) selectedTable.value = updatedTable
  }

  async function saveCurrentOrder() {
    if (!selectedTable.value) return

    try {
      await saveSchemaTypeDefinition(selectedTable.value)
      ElMessage.success('配置已保存')
    } catch (error) {
      ElMessage.error(`保存失败: ${getErrorMessage(error)}`)
    }
  }

  const handleRuleChange = async () => {
    await saveCurrentOrder()
  }

  const tableMutations = useSchemaManagerTableMutations({
    schemas,
    selectedTable,
    submitting,
    newTableForm,
    editTableForm,
    showCreateDialog,
    showEditTableDialog,
    fetchSchemas,
    refreshSelectedTable,
  })

  const fieldMutations = useSchemaManagerFieldMutations({
    selectedTable,
    submitting,
    newFieldForm,
    editFieldForm,
    showAddFieldDialog,
    showEditFieldDialog,
    refreshSelectedTable,
  })

  return {
    selectTable,
    fetchSchemas,
    saveCurrentOrder,
    handleRuleChange,
    ...tableMutations,
    ...fieldMutations,
  }
}
