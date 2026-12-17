import type { ProgressOptions, TaskInfo } from './types'
import { generateTaskId } from './taskProgressUtils'

export class TaskRegistry {
  private tasks = new Map<string, TaskInfo>()

  create(name: string, options: ProgressOptions = {}) {
    const taskId = generateTaskId()
    const task: TaskInfo = {
      id: taskId,
      name,
      status: 'pending',
      progress: 0,
      startTime: Date.now(),
      canCancel: options.canCancel !== false
    }

    this.tasks.set(taskId, task)
    return taskId
  }

  get(taskId: string) {
    return this.tasks.get(taskId)
  }

  cleanup(maxAge: number, now = Date.now()) {
    for (const [taskId, task] of this.tasks.entries()) {
      if (task.endTime && now - task.endTime > maxAge) {
        this.tasks.delete(taskId)
      }
    }
  }
}
