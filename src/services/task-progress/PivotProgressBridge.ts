export type PivotProgressHandler = (taskId: string, progress: number, message?: string) => void

export class PivotProgressBridge {
  private cleanup: (() => void) | null = null

  ensureListener(onProgress: PivotProgressHandler) {
    if (this.cleanup) return

    this.cleanup = window.electronAPI.pivot.onProgressUpdate(({ taskId, progress, message }) => {
      onProgress(taskId, progress, message)
    })
  }

  register(taskId: string) {
    return window.electronAPI.pivot.registerProgress(taskId)
  }

  async cancel(taskId: string) {
    try {
      await window.electronAPI.pivot.cancelTask(taskId)
    } catch {
      // 取消请求失败不应阻塞本地任务状态收敛。
    }
  }
}
