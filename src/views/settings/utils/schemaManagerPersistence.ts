import {
  buildNewSchemaTypeDefinition,
  buildSchemaTypeDefinition,
  cloneForIpc,
  mapDataConfigToSchemas
} from './schemaManagerUtils'

export async function fetchSchemaDefinitions() {
  const response = await window.electronAPI.config.getDataConfig()
  const config = response?.success ? response.data : response
  return mapDataConfigToSchemas(config || {})
}

export async function createSchemaTypeDefinition(form: { name: string; display_name: string; icon?: string }) {
  const payload = cloneForIpc(buildNewSchemaTypeDefinition(form))
  const response = await window.electronAPI.config.saveDataType({
    key: form.name,
    typeDef: payload,
  })

  assertConfigResponse(response)
}

export async function saveSchemaTypeDefinition(table: any, overrides: Record<string, any> = {}) {
  const payload = cloneForIpc(buildSchemaTypeDefinition(table, overrides))
  const response = await window.electronAPI.config.saveDataType({
    key: table.name,
    typeDef: payload,
  })

  assertConfigResponse(response)
}

export async function deleteSchemaTypeDefinition(tableName: string) {
  const response = await window.electronAPI.config.deleteDataType(tableName)
  assertConfigResponse(response)
}

export function assertConfigResponse(response: any) {
  if (response === false) throw new Error('配置保存失败')
  if (response && typeof response === 'object' && 'success' in response && !response.success) {
    throw new Error(response.message || '配置保存失败')
  }
}

export function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}
