import type { Ref } from 'vue'

export interface RunDedicatedPluginOptions {
  pluginId: string
  params?: Record<string, any>
  loading: { value: boolean }
  rows: { value: any[] }
  failureMessage: string
  logLabel: string
}

export type RunDedicatedPlugin = (options: RunDedicatedPluginOptions) => Promise<void>
export type OpenDedicatedDetailTab = (tab: unknown, missingMessage: string) => void

export interface PluginDedicatedPanelOptions {
  caseId: Ref<string | number | undefined>
  runDedicatedPlugin: RunDedicatedPlugin
  openDetailTab: OpenDedicatedDetailTab
}
