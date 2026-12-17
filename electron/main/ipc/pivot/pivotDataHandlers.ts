import { ipcMain } from 'electron'
import type { PivotTableService } from '../../services/PivotTableService'
import type { DrilldownParams, PivotResult } from '../../types/pivot'
import { toPivotMessageResponse, toPivotResponse } from './pivotResponse'
import { pivotBackgroundTasks } from './pivotTaskState'
import { assertAuthorizedPath } from '../fileHandlers/fileAuthorization'

export function registerPivotDataHandlers(pivotService: PivotTableService): void {
  ipcMain.handle('pivot:drilldown', async (_, params: DrilldownParams) => {
    return toPivotResponse(() => pivotService.getDrilldownData(params))
  })

  ipcMain.handle('pivot:bank-summary', async (_, params) => {
    return toPivotResponse(() => pivotService.getBankPivotSummary(params))
  })

  ipcMain.handle('pivot:bank-drilldown', async (_, params) => {
    return toPivotResponse(() => pivotService.getBankPivotDrilldown(params))
  })

  ipcMain.handle('pivot:export', async (_, params: { filePath: string; taskId?: string; result?: PivotResult }) => {
    return toPivotMessageResponse(
      async () => {
        // 优先按 taskId 引用主进程缓存的结果，避免大结果整体经 IPC 回传；
        // 缓存过期（任务表 TTL）时由前端回退到携带完整 result 的旧路径
        const cachedResult = params.taskId ? pivotBackgroundTasks.get(params.taskId)?.result : undefined
        const result = cachedResult || params.result
        if (!result) throw new Error('导出结果已过期，请重新生成透视表后再导出')
        // 写盘路径必须来自文件对话框，渲染进程不能任意指定
        const filePath = assertAuthorizedPath(params?.filePath, 'write')
        return pivotService.exportPivotToExcel(filePath, result)
      },
      '导出成功',
      '导出失败'
    )
  })
}
