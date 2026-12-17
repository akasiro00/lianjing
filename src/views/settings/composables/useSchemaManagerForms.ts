import { reactive, ref, type Ref } from 'vue'
import {
  assignSchemaFieldFormIfChanged,
  normalizeSchemaFieldForm,
  type SchemaFieldFormModel,
} from '../utils/schemaManagerUtils'

export interface SchemaTableFormModel {
  name: string
  display_name: string
  icon: string
}

export function useSchemaManagerForms(selectedTable: Ref<any | null>) {
  const showCreateDialog = ref(false)
  const showAddFieldDialog = ref(false)
  const showEditFieldDialog = ref(false)
  const showEditTableDialog = ref(false)

  const newTableForm = reactive<SchemaTableFormModel>(createEmptyTableForm())
  const editTableForm = reactive<SchemaTableFormModel>(createEmptyTableForm(''))
  const newFieldForm = reactive<SchemaFieldFormModel>(normalizeSchemaFieldForm())
  const editFieldForm = reactive<SchemaFieldFormModel>(normalizeSchemaFieldForm())

  const assignFieldForm = (target: SchemaFieldFormModel, source: Partial<SchemaFieldFormModel>) => {
    assignSchemaFieldFormIfChanged(target, source)
  }

  const assignTableForm = (target: SchemaTableFormModel, source: Partial<SchemaTableFormModel>) => {
    Object.assign(target, {
      name: source.name || '',
      display_name: source.display_name || '',
      icon: source.icon ?? '',
    })
  }

  const openCreateDialog = () => {
    assignTableForm(newTableForm, createEmptyTableForm())
    showCreateDialog.value = true
  }

  const openAddFieldDialog = () => {
    assignFieldForm(newFieldForm, {})
    showAddFieldDialog.value = true
  }

  const openEditFieldDialog = (field: Partial<SchemaFieldFormModel>) => {
    assignFieldForm(editFieldForm, field)
    showEditFieldDialog.value = true
  }

  const openEditTableDialog = () => {
    if (!selectedTable.value) return

    assignTableForm(editTableForm, {
      name: selectedTable.value.name,
      display_name: selectedTable.value.display_name,
      icon: selectedTable.value.icon,
    })
    showEditTableDialog.value = true
  }

  return {
    showCreateDialog,
    showAddFieldDialog,
    showEditFieldDialog,
    showEditTableDialog,
    newTableForm,
    newFieldForm,
    editFieldForm,
    editTableForm,
    assignFieldForm,
    assignTableForm,
    openCreateDialog,
    openAddFieldDialog,
    openEditFieldDialog,
    openEditTableDialog,
  }
}

function createEmptyTableForm(icon = 'Document'): SchemaTableFormModel {
  return {
    name: '',
    display_name: '',
    icon,
  }
}
