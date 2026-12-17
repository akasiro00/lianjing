import { ipcMain } from 'electron'
import {
  pivotBackgroundTasks,
  pivotProgressCallbacks,
  schedulePivotTaskCleanup
} from './pivotTaskState'

export function registerPivotTaskHandlers(): void {
  ipcMain.handle('pivot:task-status', async (_, taskId: string) => {
    const task = pivotBackgroundTasks.get(taskId)
    if (!task) {
      return { success: false, message: '任务不存在' }
    }

    return {
      success: true,
      data: {
        status: task.status,
        progress: task.progress,
        result: task.result,
        error: task.error
      }
    }
  })

  ipcMain.handle('pivot:register-progress', async (event, taskId: string) => {
    pivotProgressCallbacks.set(taskId, (progress: number, message: string) => {
      const task = pivotBackgroundTasks.get(taskId)
      if (task) {
        task.progress = progress
      }
      event.sender.send('pivot:progress-update', { taskId, progress, message })
    })
    return { success: true }
  })

  ipcMain.handle('pivot:cancel-task', async (_, taskId: string) => {
    const task = pivotBackgroundTasks.get(taskId)
    if (task) {
      task.status = 'cancelled'
      task.error = '任务已取消'
      const callback = pivotProgressCallbacks.get(taskId)
      callback?.(task.progress, '任务已取消')
      schedulePivotTaskCleanup(taskId)
    }
    return { success: true }
  })
}
