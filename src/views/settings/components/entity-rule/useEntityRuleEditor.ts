import { ref, watch, type Ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { createDefaultEntityRule } from './entityRuleFields'
import type { EntityExtractionRule, EntityRuleMap } from './types'

interface UseEntityRuleEditorOptions {
  modelValue: Ref<EntityRuleMap>
  emitModel: (rules: EntityRuleMap) => void
  emitChange: () => void
}

export function useEntityRuleEditor({
  modelValue,
  emitModel,
  emitChange
}: UseEntityRuleEditorOptions) {
  const activeRuleNames = ref<string[]>([])
  const extraKeyEdit = ref<Record<string, string>>({})

  const notifyChange = () => {
    emitModel(modelValue.value)
    emitChange()
  }

  const addRule = () => {
    ElMessageBox.prompt('请输入规则名称 (如: secondary)', '新增规则', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      inputPattern: /^[a-zA-Z0-9_]+$/,
      inputErrorMessage: '只能包含字母、数字和下划线'
    }).then(({ value }) => {
      const rules = modelValue.value || {}

      if (rules[value]) {
        ElMessage.warning('规则名称已存在')
        return
      }

      rules[value] = createDefaultEntityRule()
      emitModel(rules)
      emitChange()
      activeRuleNames.value.push(value)
    })
  }

  const deleteRule = (key: string | number) => {
    ElMessageBox.confirm(`确定要删除规则 "${String(key)}" 吗?`, '警告', {
      type: 'warning'
    }).then(() => {
      const rules = { ...modelValue.value }
      delete rules[String(key)]
      emitModel(rules)
      emitChange()
    })
  }

  const addExtraField = (rule: EntityExtractionRule) => {
    if (!rule.extra) rule.extra = {}
    const newKey = `new_field_${Date.now()}`
    rule.extra[newKey] = []
    extraKeyEdit.value[newKey] = ''
    notifyChange()
  }

  const removeExtraField = (rule: EntityExtractionRule, key: string | number) => {
    if (!rule.extra) return
    delete rule.extra[String(key)]
    delete extraKeyEdit.value[String(key)]
    notifyChange()
  }

  const renameExtraKey = (
    rule: EntityExtractionRule,
    oldKey: string | number,
    newKey: string
  ) => {
    const sourceKey = String(oldKey)
    if (!rule.extra || !newKey || newKey === sourceKey) return

    if (rule.extra[newKey]) {
      ElMessage.warning('属性名已存在')
      extraKeyEdit.value[sourceKey] = sourceKey
      return
    }

    const value = rule.extra[sourceKey]
    delete rule.extra[sourceKey]
    rule.extra[newKey] = value
    extraKeyEdit.value[newKey] = newKey
    delete extraKeyEdit.value[sourceKey]
    notifyChange()
  }

  watch(modelValue, (rules) => {
    const ruleNames = Object.keys(rules || {})
    if (ruleNames.length > 0 && activeRuleNames.value.length === 0) {
      activeRuleNames.value = [ruleNames[0]]
    }
  }, { immediate: true })

  return {
    activeRuleNames,
    extraKeyEdit,
    notifyChange,
    addRule,
    deleteRule,
    addExtraField,
    removeExtraField,
    renameExtraKey
  }
}
