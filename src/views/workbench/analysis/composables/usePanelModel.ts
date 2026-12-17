import { computed } from 'vue'

export const usePanelModel = <TProps extends Record<string, any>, TKey extends keyof TProps>(
  props: TProps,
  emit: (event: `update:${string}`, value: TProps[TKey]) => void,
  key: TKey
) => computed({
  get: () => props[key],
  set: (value) => emit(`update:${String(key)}`, value as TProps[TKey])
})
