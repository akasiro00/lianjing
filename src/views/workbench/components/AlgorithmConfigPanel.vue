<template>
  <div class="algorithm-config-panel">
    <div v-if="hasParams" class="algorithm-config-form">
      <PluginParamField
        v-for="field in paramsSchema"
        :key="getPluginParamKey(field)"
        :field="field"
        :model-value="localParams[getPluginParamKey(field)]"
        size="default"
        layout="stacked"
        field-class="algorithm-config-param-field"
        @update:model-value="updateField(field, $event)"
      />
    </div>
    <el-empty
      v-else
      class="algorithm-config-empty"
      description="该算法无配置参数"
    />

    <div class="algorithm-config-actions">
      <el-button @click="exportConfig">导出配置</el-button>
      <el-button type="primary" @click="save">确认修改</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, toRef } from 'vue'
import { ElMessage } from 'element-plus'
import PluginParamField from '../analysis/components/PluginParamField.vue'
import { usePluginParamForm } from '../analysis/composables/usePluginParamForm'
import {
  downloadPluginParams,
  getPluginParamKey,
  sanitizePluginParamFileName,
  type PluginParamFieldDef,
  type PluginParamValues,
} from '../analysis/utils/pluginParams'

const props = withDefaults(defineProps<{
  pluginId?: string
  algorithmName?: string
  paramsSchema?: PluginParamFieldDef[]
  modelValue?: PluginParamValues
}>(), {
  pluginId: '',
  algorithmName: '未知算法',
  paramsSchema: () => [],
  modelValue: () => ({}),
})

const emit = defineEmits<{
  'update:modelValue': [value: PluginParamValues]
  save: [value: PluginParamValues]
}>()

const paramsSchema = computed(() => props.paramsSchema || [])
const hasParams = computed(() => paramsSchema.value.length > 0)

const { localParams, setParam, saveParams } = usePluginParamForm({
  schema: paramsSchema,
  modelValue: toRef(props, 'modelValue'),
  onUpdate: value => emit('update:modelValue', value),
})

const updateField = (field: PluginParamFieldDef, value: unknown) => {
  const key = getPluginParamKey(field)
  if (!key) return
  setParam(key, value)
}

const save = () => {
  const params = saveParams()
  emit('save', params)
  ElMessage.success('参数配置已保存')
}

const exportConfig = () => {
  const baseName = sanitizePluginParamFileName(props.algorithmName || props.pluginId || 'algorithm')
  downloadPluginParams(`${baseName}_config.json`, localParams.value)
  ElMessage.success('配置已导出')
}
</script>
