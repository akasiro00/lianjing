import { serializeSelectedSubjects, type AnalysisSubjectNode } from './analysisSelection'
import { cloneForIpc } from '@/utils/ipcPayload'

export interface AnalysisPluginSelection {
  selectedBankCards: string[]
  selectedSubjectIds: Array<string | number>
  selectedSubjects: AnalysisSubjectNode[]
}

export interface AnalysisPluginRunOptions {
  failureMessage: string
  runV1Plugin?: (pluginId: string, caseId: any, bankCards: string[], params: Record<string, any>, selection: any) => Promise<any>
  getDatasetPage?: (executionId: string, datasetId: string, cursor: string | null, limit: number) => Promise<any>
  cleanupV1?: (executionId: string) => Promise<any>
}

export function buildAnalysisPluginParams(
  selection: AnalysisPluginSelection,
  extraParams: Record<string, any> = {}
) {
  return {
    cardNumbers: selection.selectedBankCards.slice(),
    subjectIds: selection.selectedSubjectIds.slice(),
    subjects: serializeSelectedSubjects(selection.selectedSubjects),
    ...extraParams
  }
}

export async function runAnalysisPlugin(
  pluginId: string,
  caseId: any,
  params: Record<string, any>,
  options: AnalysisPluginRunOptions
) {
  const runPlugin = options.runV1Plugin || window.electronAPI?.analysis?.runV1Plugin
  const getDatasetPage = options.getDatasetPage || window.electronAPI?.analysis?.getV1DatasetPage
  const cleanup = options.cleanupV1 || window.electronAPI?.analysis?.cleanupV1
  if (!runPlugin || !getDatasetPage || !cleanup) {
    throw new Error('当前环境无法执行分析插件')
  }

  const bankCards = Array.isArray(params.cardNumbers) ? params.cardNumbers.map(String) : []
  const selectedCardSet = new Set(bankCards)
  const subjects = Array.isArray(params.subjects) ? params.subjects.map((subject: any) => ({
    id: subject.id,
    type: ['person', 'company', 'bankCard', 'other'].includes(subject.type) ? subject.type : 'other',
    name: subject.name,
    bankCards: Array.isArray(subject.bankCards)
      ? subject.bankCards.map(String).filter((card: string) => selectedCardSet.has(card))
      : [],
  })) : []
  const pluginParams = Object.fromEntries(Object.entries(params).filter(([key]) => (
    !['cardNumbers', 'subjectIds', 'subjects', 'subjectId', 'subjectName', 'accounts'].includes(key)
  )))
  // contextBridge clones arguments before preload code runs, so unwrap nested Vue proxies here.
  const res = await runPlugin(
    pluginId,
    caseId,
    cloneForIpc(bankCards),
    cloneForIpc(pluginParams),
    cloneForIpc({ subjects }),
  )
  if (res?.success === false) {
    throw new Error(res.message || options.failureMessage)
  }

  const payload = res?.data || res || {}
  const executionId = payload.executionId
  const dataset = payload.result?.datasets?.[0]
  const rows: any[] = []
  try {
    if (executionId && dataset?.datasetId) {
      let cursor: string | null = null
      do {
        const response = await getDatasetPage(executionId, dataset.datasetId, cursor, 1000)
        const page = response?.data ?? response
        rows.push(...(page?.rows || []))
        cursor = page?.nextCursor || null
      } while (cursor)
    }
    return {
      rows,
      meta: { summary: payload.result?.summary, usage: payload.usage, v1: true },
      raw: payload
    }
  } finally {
    if (executionId) await cleanup(executionId)
  }
}

export function buildPluginTruncatedWarning(meta: any): string {
  return `本次仅分析前 ${meta.analyzedRows} 条流水，建议缩小对象或时间范围`
}
