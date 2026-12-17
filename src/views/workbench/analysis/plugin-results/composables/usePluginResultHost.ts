import { computed, onScopeDispose, ref, watch, type ComputedRef } from 'vue'
import { ElMessage } from 'element-plus'
import {
  buildLargeTransferHeaderStats,
  createDefaultPluginParams,
  getPluginResultViewLabel,
} from '../utils/pluginResultPresentation'
import { resolvePluginResultComponent } from '../utils/pluginResultRegistry'
import { normalizePluginParamFields } from '../../utils/pluginParams'
import { cloneForIpc } from '@/utils/ipcPayload'
import {
  buildPluginResultSelection,
  pluginUsesPerSubjectQuery,
  scopePluginResultSelection,
} from '../utils/pluginResultSubjectScope'

interface UsePluginResultHostOptions {
  plugin: ComputedRef<any>
  caseId: ComputedRef<string | number>
  selectedCardNumbers: ComputedRef<any[]>
  selectedSubjectIds: ComputedRef<any[]>
  selectedSubjects: ComputedRef<any[]>
}

export function usePluginResultHost(options: UsePluginResultHostOptions) {
  const loading = ref(false)
  const rows = ref<any[]>([])
  const columns = ref<any[]>([])
  const meta = ref<Record<string, any>>({})
  const pluginParams = ref<Record<string, any>>({})
  const v1ExecutionId = ref('')
  const v1Result = ref<Record<string, any> | null>(null)
  const v1Artifact = ref<any>(null)
  const resultSubjectKey = ref('')
  let rerunRequested = false

  const resultView = computed(() => options.plugin.value?.ui?.resultView || {})
  const paramDefs = computed(() => normalizePluginParamFields(options.plugin.value?.params))
  const resultComponent = computed(() => resolvePluginResultComponent(resultView.value))
  const viewLabel = computed(() => getPluginResultViewLabel(resultView.value))
  const headerStats = computed(() => buildLargeTransferHeaderStats(options.plugin.value?.id, rows.value))
  const isV1Plugin = computed(() => options.plugin.value?.protocol === 'analysis-plugin/v1')
  const baseSelection = computed(() => buildPluginResultSelection(
    options.selectedSubjects.value,
    options.selectedCardNumbers.value,
  ))
  const resultSubjectOptions = computed(() => baseSelection.value.subjects.map(subject => ({
    key: subject.key,
    label: subject.name,
    cardCount: subject.bankCards.length,
  })))
  const hasResultSubjectSwitch = computed(() => (
    pluginUsesPerSubjectQuery(options.plugin.value?.id) && resultSubjectOptions.value.length > 1
  ))

  const cleanupV1Execution = async () => {
    const executionId = v1ExecutionId.value
    v1ExecutionId.value = ''
    v1Result.value = null
    v1Artifact.value = null
    if (executionId) await window.electronAPI.analysis.cleanupV1(executionId)
  }

  const clearResult = () => {
    rows.value = []
    columns.value = []
    meta.value = {}
  }

  const currentSelection = () => {
    const selection = scopePluginResultSelection(
      options.plugin.value?.id,
      baseSelection.value,
      resultSubjectKey.value,
    )
    return {
      bankCards: selection.bankCards,
      subjects: selection.subjects.map(({ key: _key, ...subject }) => subject),
    }
  }

  const ensureResultSubjectKey = () => {
    const subjectOptions = resultSubjectOptions.value
    if (!subjectOptions.some(subject => subject.key === resultSubjectKey.value)) {
      resultSubjectKey.value = subjectOptions[0]?.key || ''
    }
  }

  const selectionIsWithinScope = (plugin: any, selection: ReturnType<typeof currentSelection>) => {
    const count = selection.subjects.length + selection.bankCards.length
    const min = Number(plugin?.scope?.minSelections ?? 1)
    const max = Number(plugin?.scope?.maxSelections ?? Number.MAX_SAFE_INTEGER)
    return count >= min && count <= max
  }

  const initialize = () => {
    void cleanupV1Execution()
    ensureResultSubjectKey()
    pluginParams.value = createDefaultPluginParams(paramDefs.value)
    clearResult()
  }

  const selectResultSubject = (subjectKey: string) => {
    if (!subjectKey || subjectKey === resultSubjectKey.value) return
    resultSubjectKey.value = subjectKey
    void runAnalysis()
  }

  const cancelAnalysis = async () => {
    if (!loading.value) return
    rerunRequested = false
    try {
      await window.electronAPI.analysis.cancelActiveV1()
    } catch {
      // 取消请求本身失败无需打扰用户，运行中的任务会按原路径结束
    }
  }

  const runAnalysis = async () => {
    if (loading.value) {
      rerunRequested = true
      return
    }

    const plugin = options.plugin.value
    const caseId = options.caseId.value

    loading.value = true
    try {
      await cleanupV1Execution()
      if (!plugin?.id || !caseId) {
        clearResult()
        return
      }

      const failureMessage = `${plugin.name || plugin.id}执行失败`
      if (!isV1Plugin.value) throw new Error('旧版算法执行协议已停用')
      {
        const v1Params = { ...pluginParams.value }
        const selection = currentSelection()
        if (!selectionIsWithinScope(plugin, selection)) {
          clearResult()
          return
        }
        const response = await window.electronAPI.analysis.runV1Plugin(
          plugin.id,
          caseId,
          cloneForIpc(selection.bankCards),
          cloneForIpc(v1Params),
          cloneForIpc({ subjects: selection.subjects }),
        )
        if (response?.success === false) throw new Error(response.message || failureMessage)
        const payload = response?.data || {}
        v1ExecutionId.value = payload.executionId
        v1Result.value = payload.result
        v1Artifact.value = payload.resultArtifact
        meta.value = { summary: payload.result?.summary, usage: payload.usage, v1: true }
        rows.value = []
        columns.value = []
        // 结果被截断时提示，否则用户会把部分结果当成全部（审查报告 M-2）
        const summary = payload.result?.summary
        if (summary?.truncated) {
          ElMessage.warning(summary.truncatedReason
            || `命中 ${Number(summary.matchedCount || 0).toLocaleString('zh-CN')} 条，只保存了前 ${Number(summary.materializedCount || 0).toLocaleString('zh-CN')} 条，请缩小分析范围`)
        }
        return
      }
    } catch (error: any) {
      const message = String(error?.message || '')
      // 用户主动取消不是失败，给中性提示
      if (/cancel/i.test(message) || message.includes('取消')) {
        ElMessage.info('分析已取消')
      } else {
        ElMessage.error(message || `${plugin.name || plugin.id}执行失败`)
      }
      rows.value = []
      columns.value = []
      meta.value = {}
    } finally {
      loading.value = false
      if (rerunRequested) {
        rerunRequested = false
        void runAnalysis()
      }
    }
  }

  // 执行清理的唯一归属方：宿主卸载时释放当前执行（子组件不再各自 cleanup）
  onScopeDispose(() => {
    void cleanupV1Execution()
  })

  watch(
    () => ({
      pluginId: options.plugin.value?.id,
      caseId: options.caseId.value,
      cards: options.selectedCardNumbers.value.join('|'),
      subjects: options.selectedSubjectIds.value.join('|'),
    }),
    (value, oldValue) => {
      if (!oldValue || value.pluginId !== oldValue.pluginId) initialize()
      ensureResultSubjectKey()
      void runAnalysis()
    },
    { immediate: true },
  )

  return {
    loading,
    rows,
    columns,
    meta,
    pluginParams,
    resultView,
    paramDefs,
    resultComponent,
    viewLabel,
    headerStats,
    isV1Plugin,
    v1ExecutionId,
    v1Result,
    v1Artifact,
    resultSubjectKey,
    resultSubjectOptions,
    hasResultSubjectSwitch,
    selectResultSubject,
    initialize,
    runAnalysis,
    cancelAnalysis,
  }
}
