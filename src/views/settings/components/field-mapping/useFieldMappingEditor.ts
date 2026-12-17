import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { initFields } from '@/utils/fields'
import {
  filterFieldMappingRows,
  toFieldMappingDict,
  toFieldMappingRows
} from './fieldMappingUtils'
import type { FieldMappingConfig, FieldMappingRow, FieldMappingSystemKeys } from './types'

export function useFieldMappingEditor() {
  const activeTab = ref('fields')
  const saving = ref(false)
  const searchQuery = ref('')
  const fieldDictLocal = ref<FieldMappingRow[]>([])
  const iconMapLocal = ref<Record<string, string>>({})
  const addDialogVisible = ref(false)
  const newField = reactive({ key: '', value: '' })
  const systemKeys = reactive<FieldMappingSystemKeys>({
    iconMap: [],
    fieldDict: []
  })

  const filteredFields = computed(() => {
    return filterFieldMappingRows(fieldDictLocal.value, searchQuery.value)
  })

  const isSystemField = (key: string) => systemKeys.fieldDict.includes(key)
  const isSystemIcon = (key: string) => systemKeys.iconMap.includes(key)

  const applyConfig = (config: FieldMappingConfig | null) => {
    if (!config) return

    fieldDictLocal.value = toFieldMappingRows(config.fieldDict || {})
    iconMapLocal.value = { ...(config.iconMap || {}) }
    systemKeys.iconMap = config.systemKeys?.iconMap || []
    systemKeys.fieldDict = config.systemKeys?.fieldDict || []
  }

  const loadConfig = async () => {
    try {
      const res = await window.electronAPI.config.getFieldConfig()
      applyConfig(res?.success ? res.data : null)
    } catch (error) {
      ElMessage.error('加载配置失败')
      console.error(error)
    }
  }

  const save = async () => {
    saving.value = true
    try {
      const config = {
        iconMap: JSON.parse(JSON.stringify(iconMapLocal.value)),
        fieldDict: toFieldMappingDict(fieldDictLocal.value)
      }

      const res = await window.electronAPI.config.saveFieldConfig(JSON.parse(JSON.stringify(config)))
      if (res && !res.success) throw new Error(res.message)

      ElMessage.success('保存成功！新配置已生效 (部分界面可能需要刷新)')
      await initFields()
    } catch (error: any) {
      ElMessage.error('保存失败: ' + (error?.message || '未知错误'))
    } finally {
      saving.value = false
    }
  }

  const refresh = async () => {
    await loadConfig()
    ElMessage.success('界面已刷新')
  }

  const resetConfig = () => {
    ElMessageBox.confirm('确定要恢复默认设置吗？当前的自定义修改将全部丢失！', '警告', {
      type: 'warning',
      confirmButtonText: '确定重置',
      cancelButtonText: '取消'
    }).then(async () => {
      try {
        const res = await window.electronAPI.config.resetFieldConfig()
        if (res && !res.success) throw new Error(res.message)
        ElMessage.success('已恢复默认配置')
        await initFields()
        await loadConfig()
      } catch (error: any) {
        ElMessage.error('重置失败: ' + (error?.message || '未知错误'))
      }
    }).catch(() => {})
  }

  const addField = () => {
    newField.key = ''
    newField.value = ''
    addDialogVisible.value = true
  }

  const confirmAddField = () => {
    if (!newField.key || !newField.value) {
      ElMessage.warning('请填写完整')
      return
    }

    if (fieldDictLocal.value.some((field) => field.key === newField.key)) {
      ElMessage.warning('该 Key 已存在')
      return
    }

    fieldDictLocal.value.unshift({ ...newField })
    addDialogVisible.value = false
    ElMessage.success('已添加 (记得点击保存)')
  }

  const removeField = (key: string) => {
    ElMessageBox.confirm(`确定要删除字段 "${key}" 的映射吗?`, '警告', {
      type: 'warning'
    }).then(() => {
      const index = fieldDictLocal.value.findIndex((field) => field.key === key)
      if (index > -1) fieldDictLocal.value.splice(index, 1)
    }).catch(() => {})
  }

  const updateFieldValue = (key: string, value: string) => {
    const field = fieldDictLocal.value.find((item) => item.key === key)
    if (field) field.value = value
  }

  const updateIcon = (key: string, value: string) => {
    iconMapLocal.value[key] = value
  }

  const addIcon = () => {
    ElMessageBox.prompt('请输入新的图标 Key (类型名称)', '添加图标', {
      inputPattern: /.+/,
      inputErrorMessage: '不能为空'
    }).then(({ value }) => {
      if (iconMapLocal.value[value]) {
        ElMessage.warning('已存在')
      } else {
        iconMapLocal.value[value] = '❓'
      }
    }).catch(() => {})
  }

  const removeIcon = (key: string) => {
    ElMessageBox.confirm(`确定要删除图标映射 "${key}" 吗?`, '提示', {
      type: 'warning'
    }).then(() => {
      delete iconMapLocal.value[key]
    }).catch(() => {})
  }

  onMounted(() => {
    loadConfig()
  })

  return {
    activeTab,
    saving,
    searchQuery,
    filteredFields,
    iconMapLocal,
    addDialogVisible,
    newField,
    isSystemField,
    isSystemIcon,
    save,
    refresh,
    resetConfig,
    addField,
    confirmAddField,
    removeField,
    updateFieldValue,
    updateIcon,
    addIcon,
    removeIcon
  }
}
