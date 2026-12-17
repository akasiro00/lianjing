import * as fs from 'fs'
import * as path from 'path'
import { getContainer, getTypes } from '../../di/lazyContainer'
import type { DataConfigService } from '../DataConfigService'

export interface PivotDataTypeConfig {
  table: string
  fields: Array<{ key: string; label: string; type: string }>
}

let dataConfigCache: Record<string, PivotDataTypeConfig> = {}

export async function loadPivotDataConfig(): Promise<Record<string, PivotDataTypeConfig>> {
  if (Object.keys(dataConfigCache).length > 0) {
    return dataConfigCache
  }

  try {
    const config = getContainer().get<DataConfigService>(getTypes().DataConfigService)
    const dataConfig = await config.getDataConfig()
    dataConfigCache = normalizeDataConfig(dataConfig as Record<string, any>)
    return dataConfigCache
  } catch (error) {
    console.error('[PivotDataConfig] Failed to load from DataConfigService:', error)
  }

  try {
    const configPath = path.join(__dirname, '..', '..', '..', 'common', 'DataConfig.json')
    const configData = JSON.parse(fs.readFileSync(configPath, 'utf-8'))
    dataConfigCache = normalizeDataConfig(configData as Record<string, any>)
    return dataConfigCache
  } catch (fileError) {
    console.error('[PivotDataConfig] Failed to load DataConfig.json:', fileError)
    return {}
  }
}

export async function getPivotDataTypeConfig(dataType: string): Promise<PivotDataTypeConfig | null> {
  const config = await loadPivotDataConfig()
  return config[dataType] || null
}

function normalizeDataConfig(dataConfig: Record<string, any>): Record<string, PivotDataTypeConfig> {
  const normalized: Record<string, PivotDataTypeConfig> = {}

  for (const [key, value] of Object.entries(dataConfig)) {
    if (value?.table && value?.fields) {
      normalized[key] = {
        table: value.table,
        fields: value.fields.map((field: any) => ({
          key: field.key,
          label: field.label,
          type: field.type || 'string'
        }))
      }
    }
  }

  return normalized
}
