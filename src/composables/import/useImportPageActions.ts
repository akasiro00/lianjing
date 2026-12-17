import { toRaw } from 'vue'
import { ElMessage } from 'element-plus'
import type { ImportExecutionPayload, ImportFileConfig } from './importExecutionTypes'
import type { Group } from './useImportState'

type CaseIdRef = {
  value: number | string | null | undefined
}

interface UseImportPageActionsOptions {
  currentCaseId: CaseIdRef
  groups: {
    value: Record<string, Group>
  }
  hasValidMapping: (key: string) => boolean
  resolveCustomValues: (group: Group) => Record<string, unknown>
  executeImport: (payload: ImportExecutionPayload) => Promise<void>
}

const buildGroupImportConfig = (
  group: Group,
  resolveCustomValues: (group: Group) => Record<string, unknown>,
): ImportFileConfig => ({
  filePath: group.filePath,
  adapterId: group.adapterId,
  sheetName: group.sheetName,
  dataType: group.dataType,
  mapping: toRaw(group.mapping),
  columnSplits: toRaw(group.columnSplits || []),
  debitCreditMappings: toRaw(group.debitCreditMappings || {}),
  headers: group.headers,
  customValues: resolveCustomValues(group),
})

const buildBatchImportPayload = (
  caseId: number | string,
  groups: Record<string, Group>,
  hasValidMapping: (key: string) => boolean,
  resolveCustomValues: (group: Group) => Record<string, unknown>,
): ImportExecutionPayload => ({
  caseId,
  data: Object.keys(groups)
    .filter(hasValidMapping)
    .map(key => buildGroupImportConfig(groups[key], resolveCustomValues)),
})

export function useImportPageActions({
  currentCaseId,
  groups,
  hasValidMapping,
  resolveCustomValues,
  executeImport,
}: UseImportPageActionsOptions) {
  const getCaseId = () => {
    const caseId = currentCaseId.value
    if (caseId) return caseId

    ElMessage.warning('未选择案件，无法导入')
    return null
  }

  const importSingleGroup = async (key: string) => {
    const caseId = getCaseId()
    if (!caseId) return

    const group = groups.value[key]
    if (!group) return

    await executeImport({
      caseId,
      ...buildGroupImportConfig(group, resolveCustomValues),
    })
  }

  const importAll = async () => {
    const caseId = getCaseId()
    if (!caseId) return

    const payload = buildBatchImportPayload(
      caseId,
      groups.value,
      hasValidMapping,
      resolveCustomValues,
    )

    if (!payload.data?.length) return
    await executeImport(payload)
  }

  return {
    importSingleGroup,
    importAll,
  }
}
