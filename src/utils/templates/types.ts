import type {
  DataImportColumnSplit,
  DataImportDebitCreditMappings,
  ImportTemplateMappings,
} from '../../../electron/common/types'

export type {
  ImportTemplateMappings,
  ImportTemplateRecord,
  SaveImportTemplateRequest
} from '../../../electron/common/types'

export interface Template {
  id: string
  name: string
  dataType: string
  isSystem: boolean
  mappings: ImportTemplateMappings
  defaults?: Record<string, unknown>
  columnSplits?: DataImportColumnSplit[]
  debitCreditMappings?: DataImportDebitCreditMappings
  adapterId?: string
  adapterVersion?: string
  templateKey?: string
  source?: 'system' | 'user'
  createTime?: string
}

export interface TemplateOperationResult {
  success: boolean
  id?: string
  message?: string
}

export interface SaveUserTemplateOptions {
  id?: string
  overwrite?: boolean
  columnSplits?: DataImportColumnSplit[]
  debitCreditMappings?: DataImportDebitCreditMappings
}

export interface TemplateDetectionResult {
  type: string
  template: Template
}
