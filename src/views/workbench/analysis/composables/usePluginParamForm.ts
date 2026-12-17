import { ref, watch, type Ref } from 'vue'
import {
  mergePluginParamValues,
  type PluginParamFieldDef,
  type PluginParamValues,
} from '../utils/pluginParams'

interface UsePluginParamFormOptions {
  schema: Readonly<Ref<PluginParamFieldDef[]>>
  modelValue: Readonly<Ref<PluginParamValues | undefined>>
  onUpdate?: (value: PluginParamValues) => void
}

export function usePluginParamForm(options: UsePluginParamFormOptions) {
  const localParams = ref<PluginParamValues>({})

  const syncFromProps = () => {
    localParams.value = mergePluginParamValues(options.schema.value, options.modelValue.value || {})
  }

  const emitUpdate = () => {
    options.onUpdate?.({ ...localParams.value })
  }

  const setParam = (key: string, value: unknown) => {
    localParams.value = {
      ...localParams.value,
      [key]: value,
    }
    emitUpdate()
  }

  const saveParams = () => {
    emitUpdate()
    return { ...localParams.value }
  }

  const resetParams = () => {
    syncFromProps()
    emitUpdate()
  }

  watch(
    () => [options.schema.value, options.modelValue.value] as const,
    syncFromProps,
    { immediate: true, deep: true },
  )

  return {
    localParams,
    setParam,
    saveParams,
    resetParams,
  }
}
