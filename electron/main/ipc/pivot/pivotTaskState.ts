export interface PivotBackgroundTask {
  promise: Promise<any>
  progress: number
  status: 'running' | 'completed' | 'failed' | 'cancelled'
  result?: any
  error?: string
}

export const pivotBackgroundTasks = new Map<string, PivotBackgroundTask>()
export const pivotProgressCallbacks = new Map<string, (progress: number, message: string) => void>()

const TASK_RESULT_TTL_MS = 5 * 60 * 1000

export function schedulePivotTaskCleanup(taskId: string): void {
  setTimeout(() => {
    pivotBackgroundTasks.delete(taskId)
    pivotProgressCallbacks.delete(taskId)
  }, TASK_RESULT_TTL_MS)
}
