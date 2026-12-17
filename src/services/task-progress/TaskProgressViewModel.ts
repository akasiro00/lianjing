import { reactive, ref, type Ref } from 'vue'
import type { ProgressOptions, TaskInfo, TaskProgressConfig } from './types'
import { TaskElapsedTimer } from './TaskElapsedTimer'

export class TaskProgressViewModel {
  private elapsedTimer = new TaskElapsedTimer()
  private visible: Ref<boolean> = ref(false)
  private currentTaskId: Ref<string | null> = ref(null)
  private config = reactive<TaskProgressConfig>({
    title: '任务执行中...',
    message: '',
    progress: 0,
    status: 'running',
    canCancel: true,
    elapsedTime: '0s'
  })

  getVisible() {
    return this.visible
  }

  getConfig() {
    return this.config
  }

  getCurrentTaskId() {
    return this.currentTaskId.value
  }

  isCurrentTask(taskId: string) {
    return this.currentTaskId.value === taskId
  }

  show(task: TaskInfo, options: ProgressOptions = {}) {
    this.currentTaskId.value = task.id
    this.config.title = options.title || task.name
    this.config.message = options.message || '正在执行...'
    this.config.progress = task.progress
    this.config.status = 'running'
    this.config.canCancel = options.canCancel !== false
    this.config.elapsedTime = '0s'
    this.visible.value = true
    this.startTimer()
  }

  updateProgress(task: TaskInfo, message?: string) {
    if (!this.isCurrentTask(task.id)) return
    this.config.progress = task.progress
    if (message) this.config.message = message
  }

  complete(taskId: string) {
    if (!this.isCurrentTask(taskId)) return
    this.config.progress = 100
    this.config.status = 'completed'
    this.config.message = '任务完成！'
  }

  fail(taskId: string, error: string) {
    if (!this.isCurrentTask(taskId)) return
    this.config.status = 'failed'
    this.config.message = error
  }

  hide() {
    this.visible.value = false
    this.currentTaskId.value = null
    this.stopTimer()
  }

  private startTimer() {
    this.elapsedTimer.start((elapsedTime) => {
      this.config.elapsedTime = elapsedTime
    })
  }

  private stopTimer() {
    this.elapsedTimer.stop()
  }
}
