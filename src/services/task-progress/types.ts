export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'

export interface TaskInfo {
  id: string
  name: string
  status: TaskStatus
  progress: number
  message?: string
  startTime: number
  endTime?: number
  error?: string
  result?: any
  canCancel: boolean
}

export interface ProgressOptions {
  title?: string
  message?: string
  canCancel?: boolean
  autoClose?: boolean
  closeDelay?: number
  onSuccess?: (result: any) => void
  onError?: (error: Error) => void
}

export interface TaskProgressConfig {
  title: string
  message: string
  progress: number
  status: TaskStatus
  canCancel: boolean
  elapsedTime: string
}
