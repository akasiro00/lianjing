import type { Ref } from 'vue'

export interface FieldDefinition {
  key: string
  label: string
  required?: boolean
  [key: string]: unknown
}

export interface ImportErrorFile {
  key: string
  fileName: string
  originalPath: string
  sheetName?: string
  dataType?: string
  importedCount?: number
  errors: any[]
}

export interface DiscardErrorFilePayload {
  originalPath: string
  sheetName?: string
}

export interface RetryImportPayload {
  key: string
  originalPath: string
  sheetName?: string
  dataType?: string
  data: any[]
}

export interface UseImportErrorCorrectionOptions {
  errors: () => any[]
  fieldDefinitionsMap: () => Record<string, FieldDefinition[]> | undefined
  visible: Ref<boolean>
  emitRetry: (payload: RetryImportPayload) => void
  emitDiscardFile?: (payload: DiscardErrorFilePayload) => void
  emitDiscardRemaining: () => void
}
