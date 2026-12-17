import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'
import {
  buildAnalysisPluginParams,
  buildPluginTruncatedWarning,
  runAnalysisPlugin
} from '../utils/analysisPluginRunner'

interface PluginPanelRunnerOptions {
  selectedBankCards: () => string[]
  selectedSubjectIds: () => Array<string | number>
  selectedSubjects: () => any[]
  caseId: () => string | number | undefined
  ensureDataSelected: () => boolean
}

interface RunDedicatedPluginOptions {
  pluginId: string
  params?: Record<string, any>
  loading: { value: boolean }
  rows: { value: any[] }
  failureMessage: string
  logLabel: string
}

export function useAnalysisPluginPanelRunner({
  selectedBankCards,
  selectedSubjectIds,
  selectedSubjects,
  caseId,
  ensureDataSelected
}: PluginPanelRunnerOptions) {
  const buildSelectedPluginParams = (extraParams = {}) => buildAnalysisPluginParams({
    selectedBankCards: selectedBankCards(),
    selectedSubjectIds: selectedSubjectIds(),
    selectedSubjects: selectedSubjects()
  }, extraParams)

  const warnIfPluginResultTruncated = (meta: any) => {
    if (meta?.truncated) {
      ElMessage.warning(buildPluginTruncatedWarning(meta))
    }
  }

  const runDedicatedPlugin = async ({
    pluginId,
    params = {},
    loading,
    rows,
    failureMessage,
    logLabel
  }: RunDedicatedPluginOptions) => {
    if (!ensureDataSelected()) return

    loading.value = true
    try {
      const { rows: resultRows, meta } = await runAnalysisPlugin(
        pluginId,
        caseId(),
        buildSelectedPluginParams(params),
        { failureMessage }
      )

      rows.value = resultRows
      warnIfPluginResultTruncated(meta)
    } catch (error: any) {
      logger.error(`[Analysis] ${logLabel} failed:`, error)
      ElMessage.error(error?.message || failureMessage)
      rows.value = []
    } finally {
      loading.value = false
    }
  }

  return {
    buildSelectedPluginParams,
    runDedicatedPlugin,
    warnIfPluginResultTruncated
  }
}
