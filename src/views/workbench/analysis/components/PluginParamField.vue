<template>
  <div class="plugin-param-field" :class="[`plugin-param-field--${layout}`, fieldClass]">
    <label v-if="showLabel" class="plugin-param-field-label">
      <span>{{ field.label || paramKey }}</span>
      <span v-if="field.required" class="plugin-param-field-required">*</span>
      <el-tooltip v-if="field.description" :content="field.description" placement="top">
        <span class="plugin-param-field-help">?</span>
      </el-tooltip>
    </label>

    <el-input-number
      v-if="field.type === 'number'"
      :model-value="numberValue"
      :size="size"
      :min="field.min ?? 0"
      :max="field.max ?? 999999999"
      :step="field.step ?? 1"
      class="plugin-param-number-input"
      @update:model-value="updateValue"
    />
    <el-switch
      v-else-if="field.type === 'boolean'"
      :model-value="Boolean(modelValue)"
      :size="size"
      active-text="是"
      inactive-text="否"
      class="plugin-param-switch"
      @update:model-value="updateValue"
    />
    <el-date-picker
      v-else-if="field.type === 'date'"
      :model-value="modelValue"
      type="date"
      :size="size"
      value-format="YYYY-MM-DD"
      class="plugin-param-date-input"
      @update:model-value="updateValue"
    />
    <el-select
      v-else-if="field.type === 'select'"
      :model-value="modelValue"
      :size="size"
      class="plugin-param-select"
      @update:model-value="updateValue"
    >
      <el-option
        v-for="option in field.options || []"
        :key="String(option.value)"
        :label="option.label"
        :value="option.value"
      />
    </el-select>
    <el-input
      v-else
      :model-value="textValue"
      :size="size"
      :placeholder="field.placeholder"
      clearable
      class="plugin-param-text-input"
      @update:model-value="updateValue"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { getPluginParamKey, type PluginParamFieldDef } from '../utils/pluginParams'

const props = withDefaults(defineProps<{
  field: PluginParamFieldDef
  modelValue: unknown
  size?: 'large' | 'default' | 'small'
  layout?: 'inline' | 'stacked'
  showLabel?: boolean
  fieldClass?: string
}>(), {
  size: 'small',
  layout: 'inline',
  showLabel: true,
  fieldClass: '',
})

const emit = defineEmits<{
  'update:modelValue': [value: unknown]
}>()

const paramKey = computed(() => getPluginParamKey(props.field))
const textValue = computed(() => String(props.modelValue ?? ''))
const numberValue = computed(() => {
  const value = Number(props.modelValue)
  return Number.isFinite(value) ? value : 0
})

const updateValue = (value: unknown) => {
  emit('update:modelValue', value)
}
</script>
