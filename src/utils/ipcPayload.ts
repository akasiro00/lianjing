import { toRaw } from 'vue'

export function cloneForIpc<T>(value: T): T {
  return JSON.parse(JSON.stringify(toRaw(value || {})))
}
