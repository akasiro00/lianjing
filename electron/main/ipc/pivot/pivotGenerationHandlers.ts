import { ipcMain } from 'electron'
import type { PivotTableService } from '../../services/PivotTableService'
import type { PivotConfig } from '../../types/pivot'
import { toPivotResponse } from './pivotResponse'
import {
  pivotBackgroundTasks,
  pivotProgressCallbacks,
  schedulePivotTaskCleanup
} from './pivotTaskState'

export function registerPivotGenerationHandlers(pivotService: PivotTableService): void {
  ipcMain.handle('pivot:getFields', async (_, params: { caseId: string; dataType: string }) => {
    return toPivotResponse(() => pivotService.getFields(params.caseId, params.dataType))
  })

  ipcMain.handle('pivot:generate', async (_, config: PivotConfig) => {
    return toPivotResponse(() => pivotService.generatePivot(config))
  })

  ipcMain.handle('pivot:generate-async', async (event, config: PivotConfig & { taskId: string }) => {
    const { taskId, ...pivotConfig } = config
    if (!taskId) {
      return { success: false, message: '缺少任务 ID' }
    }

    try {
      const taskPromise = pivotService.generatePivot(pivotConfig, taskId)
      pivotBackgroundTasks.set(taskId, {
        promise: taskPromise,
        progress: 0,
        status: 'running'
      })

      taskPromise.then(result => {
        const task = pivotBackgroundTasks.get(taskId)
        if (!task || task.status === 'cancelled') return
        task.status = 'completed'
        task.result = result
        task.progress = 100
        const callback = pivotProgressCallbacks.get(taskId)
        callback?.(100, '任务完成')
        schedulePivotTaskCleanup(taskId)
      }).catch((error: any) => {
        const task = pivotBackgroundTasks.get(taskId)
        if (!task || task.status === 'cancelled') return
        task.status = 'failed'
        task.error = error.message
        const callback = pivotProgressCallbacks.get(taskId)
        callback?.(task.progress, error.message)
        schedulePivotTaskCleanup(taskId)
      })

      return { success: true, data: { taskId } }
    } catch (error: any) {
      const task = pivotBackgroundTasks.get(taskId)
      if (task) {
        task.status = 'failed'
        task.error = error.message
      }
      schedulePivotTaskCleanup(taskId)
      return { success: false, message: error.message }
    }
  })
}
