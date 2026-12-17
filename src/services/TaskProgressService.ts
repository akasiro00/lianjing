/**
 * @file TaskProgressService.ts
 * @description 全局任务进度服务 - 统一管理长时间运行任务的进度显示
 * @date 2026-04-01
 */

import { ElMessage } from 'element-plus'
import type { Ref } from 'vue'
import type { ProgressOptions, TaskInfo, TaskProgressConfig } from './task-progress/types'
import { PivotProgressBridge } from './task-progress/PivotProgressBridge'
import { TaskRegistry } from './task-progress/TaskRegistry'
import { TaskProgressViewModel } from './task-progress/TaskProgressViewModel'
import { clampProgress, normalizeTaskError } from './task-progress/taskProgressUtils'

export type { ProgressOptions, TaskInfo, TaskProgressConfig, TaskStatus } from './task-progress/types'

/**
 * 任务进度服务 - 单例
 */
class TaskProgressServiceClass {
  private tasks = new TaskRegistry()
  private viewModel = new TaskProgressViewModel()
  private pivotBridge = new PivotProgressBridge()

  /**
   * 获取进度条可见性引用（用于在根组件中绑定）
   */
  getProgressVisible(): Ref<boolean> {
    return this.viewModel.getVisible()
  }

  /**
   * 获取当前进度配置引用
   */
  getProgressConfig(): TaskProgressConfig {
    return this.viewModel.getConfig()
  }

  /**
   * 获取当前任务 ID
   */
  getCurrentTaskId(): string | null {
    return this.viewModel.getCurrentTaskId()
  }

  /**
   * 创建新任务
   */
  createTask(name: string, options: ProgressOptions = {}): string {
    return this.tasks.create(name, options)
  }

  /**
   * 更新任务进度
   */
  updateProgress(taskId: string, progress: number, message?: string): void {
    const task = this.tasks.get(taskId)
    if (!task) return

    task.progress = clampProgress(progress)
    if (message) task.message = message
    this.viewModel.updateProgress(task, message)
  }

  /**
   * 显示进度条
   */
  showProgress(taskId: string, options: ProgressOptions = {}): void {
    const task = this.tasks.get(taskId)
    if (!task) return

    this.viewModel.show(task, options)
  }

  /**
   * 标记任务完成
   */
  completeTask(taskId: string, result?: any, options: ProgressOptions = {}): void {
    const task = this.tasks.get(taskId)
    if (!task) return

    task.status = 'completed'
    task.endTime = Date.now()
    task.result = result

    this.viewModel.complete(taskId)

    // 成功回调
    options.onSuccess?.(result)

    // 自动关闭
    if (options.autoClose !== false) {
      setTimeout(() => {
        this.hideProgress()
        ElMessage.success(`${task.name} 完成！`)
      }, options.closeDelay || 1000)
    }
  }

  /**
   * 标记任务失败
   */
  failTask(taskId: string, error: Error | string, options: ProgressOptions = {}): void {
    const task = this.tasks.get(taskId)
    if (!task) return

    task.status = 'failed'
    task.endTime = Date.now()
    task.error = normalizeTaskError(error)

    this.viewModel.fail(taskId, task.error)

    // 错误回调
    options.onError?.(typeof error === 'string' ? new Error(error) : error)

    // 自动关闭
    if (options.autoClose !== false) {
      setTimeout(() => {
        this.hideProgress()
        ElMessage.error(`${task.name} 失败：${task.error}`)
      }, options.closeDelay || 3000)
    }
  }

  /**
   * 隐藏进度条
   */
  hideProgress(): void {
    this.viewModel.hide()
  }

  /**
   * 取消任务
   */
  async cancelTask(taskId: string): Promise<void> {
    const task = this.tasks.get(taskId)
    if (!task || !task.canCancel) return

    task.status = 'cancelled'
    task.endTime = Date.now()

    await this.pivotBridge.cancel(taskId)

    this.hideProgress()
    ElMessage.info('任务已取消')
  }

  /**
   * 执行任务并显示进度（简化版 - 用于没有真实进度的任务）
   */
  async runTask<T>(
    name: string,
    taskFn: () => Promise<T>,
    options: ProgressOptions = {}
  ): Promise<T> {
    const taskId = this.createTask(name, options)
    
    try {
      this.pivotBridge.ensureListener((progressTaskId, progress, message) => {
        this.updateProgress(progressTaskId, progress, message)
      })
      await this.pivotBridge.register(taskId)
      
      this.showProgress(taskId, options)
      
      const result = await taskFn()
      
      this.completeTask(taskId, result, options)
      return result
    } catch (error: any) {
      this.failTask(taskId, error, options)
      throw error
    }
  }

  /**
   * 执行异步任务并显示真实进度
   */
  async runTaskWithProgress<T>(
    name: string,
    taskFn: (taskId: string, updateProgress: (progress: number, message: string) => void) => Promise<T>,
    options: ProgressOptions = {}
  ): Promise<T> {
    const taskId = this.createTask(name, options)
    
    try {
      this.showProgress(taskId, options)
      
      const result = await taskFn(taskId, (progress, message) => {
        this.updateProgress(taskId, progress, message)
      })
      
      this.completeTask(taskId, result, options)
      return result
    } catch (error: any) {
      this.failTask(taskId, error, options)
      throw error
    }
  }

  /**
   * 获取任务信息
   */
  getTask(taskId: string): TaskInfo | undefined {
    return this.tasks.get(taskId)
  }

  /**
   * 清理已完成的任务
   */
  cleanup(maxAge: number = 5 * 60 * 1000): void {
    this.tasks.cleanup(maxAge)
  }
}

// 导出单例
export const TaskProgressService = new TaskProgressServiceClass()
