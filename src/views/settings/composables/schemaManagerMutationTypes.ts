import type { Ref } from 'vue'

import type { SchemaFieldFormModel } from '../utils/schemaManagerUtils'
import type { SchemaTableFormModel } from './useSchemaManagerForms'

export interface UseSchemaManagerMutationsOptions {
  schemas: Ref<any[]>
  selectedTable: Ref<any | null>
  loading: Ref<boolean>
  submitting: Ref<boolean>
  newTableForm: SchemaTableFormModel
  newFieldForm: SchemaFieldFormModel
  editFieldForm: SchemaFieldFormModel
  editTableForm: SchemaTableFormModel
  showCreateDialog: Ref<boolean>
  showAddFieldDialog: Ref<boolean>
  showEditFieldDialog: Ref<boolean>
  showEditTableDialog: Ref<boolean>
}

export type FetchSchemas = () => Promise<void>
export type RefreshSelectedTable = (tableName?: string) => Promise<void>
