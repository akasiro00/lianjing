import { ref, type Ref } from 'vue'
import type { ColumnDef } from '@/composables/useColumnResize'
import { fieldOrders, getFieldLabel } from '@/utils/fields'
import { logger } from '@/utils/logger'

const excludedDataFields = new Set([
  'id',
  'case_id',
  'extra_data',
  'row_hash',
  'created_at',
  'updated_at',
])

export function useDataWarehouseColumns(currentDataType: Ref<string>, rows: Ref<any[]>) {
  const columnConfig = ref<ColumnDef[]>([])

  const initColumns = () => {
    const keys = collectColumnKeys(currentDataType.value, rows.value)
    const savedConfig = readSavedColumnConfig(currentDataType.value)
    const nextConfig = buildColumnConfig(currentDataType.value, keys, savedConfig)

    if (JSON.stringify(nextConfig) !== JSON.stringify(columnConfig.value)) {
      columnConfig.value = nextConfig
    }
  }

  const saveColumnConfig = () => {
    localStorage.setItem(getStorageKey(currentDataType.value), JSON.stringify(columnConfig.value))
  }

  return {
    columnConfig,
    initColumns,
    saveColumnConfig,
  }
}

function collectColumnKeys(dataType: string, rows: any[]) {
  const keys = new Set<string>()

  ;(fieldOrders[dataType] || []).forEach(key => keys.add(key))
  rows.forEach(row => {
    Object.keys(row).forEach(key => {
      if (!excludedDataFields.has(key)) keys.add(key)
    })
  })

  return Array.from(keys)
}

function buildColumnConfig(dataType: string, keys: string[], savedConfig: ColumnDef[]) {
  const remainingKeys = [...keys]
  const columns: ColumnDef[] = []

  savedConfig.forEach(savedColumn => {
    if (remainingKeys.includes(savedColumn.key)) {
      columns.push(createColumn(dataType, savedColumn.key, savedColumn.visible))
      remainingKeys.splice(remainingKeys.indexOf(savedColumn.key), 1)
    }
  })

  remainingKeys.forEach(key => {
    columns.push(createColumn(dataType, key, true))
  })

  return columns
}

function createColumn(dataType: string, key: string, visible = true): ColumnDef {
  return {
    key,
    label: getFieldLabel(dataType, key),
    visible,
    sortable: true,
    minWidth: 120,
  }
}

function readSavedColumnConfig(dataType: string): ColumnDef[] {
  const savedConfig = localStorage.getItem(getStorageKey(dataType))
  try {
    return savedConfig ? JSON.parse(savedConfig) : []
  } catch (error) {
    logger.error('Failed to parse saved column config', error)
    return []
  }
}

function getStorageKey(dataType: string) {
  return `columnConfig_${dataType}`
}
