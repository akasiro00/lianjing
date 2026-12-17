import { ElMessage } from 'element-plus'

export function openAnalysisDetailTab(
  openTab: (tab: unknown) => void,
  tab: unknown,
  missingMessage: string
) {
  if (!tab) {
    ElMessage.warning(missingMessage)
    return
  }

  openTab(tab)
}
