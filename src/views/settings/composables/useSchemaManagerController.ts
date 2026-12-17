import { onMounted, ref } from 'vue'
import { useSchemaFieldSorting } from './useSchemaFieldSorting'
import { useSchemaImportExport } from './useSchemaImportExport'
import { useSchemaManagerForms } from './useSchemaManagerForms'
import { useSchemaManagerMutations } from './useSchemaManagerMutations'
import { createRules, fieldRules, fieldTypeLabel } from './schemaManagerRules'

export function useSchemaManagerController() {
  const schemas = ref<any[]>([])
  const selectedTable = ref<any | null>(null)
  const activeTab = ref('fields')
  const loading = ref(false)
  const submitting = ref(false)

  const forms = useSchemaManagerForms(selectedTable)
  const mutations = useSchemaManagerMutations({
    schemas,
    selectedTable,
    loading,
    submitting,
    newTableForm: forms.newTableForm,
    newFieldForm: forms.newFieldForm,
    editFieldForm: forms.editFieldForm,
    editTableForm: forms.editTableForm,
    showCreateDialog: forms.showCreateDialog,
    showAddFieldDialog: forms.showAddFieldDialog,
    showEditFieldDialog: forms.showEditFieldDialog,
    showEditTableDialog: forms.showEditTableDialog,
  })

  const importExport = useSchemaImportExport({
    schemas,
    loading,
    fetchSchemas: mutations.fetchSchemas,
  })

  useSchemaFieldSorting({
    selectedTable,
    onOrderChange: mutations.saveCurrentOrder,
  })

  onMounted(() => {
    void mutations.fetchSchemas()
  })

  return {
    schemas,
    selectedTable,
    activeTab,
    loading,
    submitting,
    createRules,
    fieldRules,
    fieldTypeLabel,
    ...forms,
    ...importExport,
    ...mutations,
  }
}
