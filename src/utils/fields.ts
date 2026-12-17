import { reactive } from 'vue'

import { defaultFieldDict, defaultIconMap } from './fieldDefaults'

export interface FieldConfig {
  key: string
  label: string
  [key: string]: any
}

export interface DataConfigType {
  label: string
  icon: string
  fields: FieldConfig[]
  [key: string]: any
}

export let _dataConfig: Record<string, DataConfigType> = reactive({})

export const iconMap = reactive<Record<string, string>>({ ...defaultIconMap })
export const fieldDict = reactive<Record<string, string>>({ ...defaultFieldDict })
export const fieldOrders = reactive<Record<string, string[]>>({})
export const dataTypes = reactive<Record<string, string>>({})
export const dataTypeIcons = reactive<Record<string, string>>({})

let _isInitialized = false
let _isSubscribed = false

export const getDataConfig = () => _dataConfig

export const initFields = async () => {
  try {
    if (!window.electronAPI) return

    if (!_isSubscribed && typeof window.electronAPI.config.onConfigChanged === 'function') {
      window.electronAPI.config.onConfigChanged((data: any) => {
        console.log('[Fields] Config changed event received:', data)
        initFields()
      })
      _isSubscribed = true
    }

    const resData = await window.electronAPI.config.getDataConfig()
    const dataConfig = (resData && resData.success) ? resData.data : null

    if (dataConfig) {
      Object.keys(_dataConfig).forEach(key => delete _dataConfig[key])
      Object.assign(_dataConfig, dataConfig)
    }

    const resField = await window.electronAPI.config.getFieldConfig()
    const fieldConfig = (resField && resField.success) ? resField.data : null

    if (fieldConfig?.iconMap) {
      Object.assign(iconMap, fieldConfig.iconMap)
    }
    if (fieldConfig?.fieldDict) {
      Object.assign(fieldDict, fieldConfig.fieldDict)
    }

    refreshDerivedMaps()
    _isInitialized = true
  } catch (error) {
    console.error('[Fields] Failed to load config', error)
  }
}

const resetDerivedMaps = () => {
  Object.keys(dataTypes).forEach(key => delete dataTypes[key])
  Object.keys(dataTypeIcons).forEach(key => delete dataTypeIcons[key])
  Object.keys(fieldOrders).forEach(key => delete fieldOrders[key])
}

const refreshDerivedMaps = () => {
  resetDerivedMaps()

  Object.entries(_dataConfig).forEach(([key, config]) => {
    dataTypes[key] = config.label
    dataTypeIcons[key] = iconMap[config.icon] || defaultIconMap.Document
    fieldOrders[key] = []

    ;(config.fields || []).forEach(field => {
      if (!fieldDict[field.key]) {
        fieldDict[field.key] = field.label
      }
      fieldOrders[key].push(field.key)
    })
  })
}

export const getFieldLabel = (dataType: string | null | undefined, fieldKey: string): string => {
  if (fieldDict[fieldKey]) {
    return fieldDict[fieldKey]
  }

  if (dataType) {
    const config = _dataConfig[dataType]
    const field = config?.fields?.find(item => item.key === fieldKey)
    if (field) return field.label
  }

  if (fieldKey.includes('amount') || fieldKey === 'money') return '金额'
  if (fieldKey.includes('name') || fieldKey.includes('xm')) return '名称'
  if (fieldKey.includes('time') || fieldKey.includes('date')) return '时间/日期'
  if (fieldKey === 'isTarget') return '是否目标'

  return fieldKey
}
