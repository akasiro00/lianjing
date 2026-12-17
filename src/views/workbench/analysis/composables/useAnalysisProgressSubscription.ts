import { onMounted, onUnmounted, type Ref } from 'vue'
import { throttle } from 'lodash'

type Cleanup = () => void

export interface AnalysisProgressState {
  jobId: string
  percentage: number
  message: string
  currentPlugin: string
  completed: number
  total: number
  speed: number
  eta: number
  cancelling: boolean
}

interface AnalysisProgressJob {
  jobId?: string
  taskId?: string
  percentage?: number
  message?: string
  operatorId?: string
  currentPlugin?: string
  completed?: number
  total?: number
  speed?: number
  eta?: number
}

interface UseAnalysisProgressSubscriptionOptions {
  analyzing: Ref<boolean>
  selectedAlgorithms: Ref<string[]>
  progress: Ref<AnalysisProgressState>
}

export function useAnalysisProgressSubscription({
  analyzing,
  selectedAlgorithms,
  progress
}: UseAnalysisProgressSubscriptionOptions) {
  let cleanupProgress: Cleanup | null = null

  const updateProgress = throttle((job: AnalysisProgressJob) => {
    const percentage = job.percentage ?? progress.value.percentage

    if (!analyzing.value || (percentage >= 100 && selectedAlgorithms.value.length !== 1)) {
      return
    }

    progress.value = {
      ...progress.value,
      jobId: job.jobId || job.taskId || progress.value.jobId,
      percentage,
      message: job.message || '正在分析...',
      currentPlugin: job.operatorId || job.currentPlugin || progress.value.currentPlugin,
      completed: job.completed ?? percentage,
      total: job.total ?? 100,
      speed: job.speed ?? 0,
      eta: job.eta ?? 0
    }
  }, 200, { leading: true, trailing: true })

  const stopProgressSubscription = () => {
    updateProgress.cancel()
    cleanupProgress?.()
    cleanupProgress = null
  }

  onMounted(() => {
    const subscribe = window.electronAPI?.analysis?.onProgress
    if (!subscribe) return

    cleanupProgress = subscribe((job) => {
      updateProgress(job)
    })
  })

  onUnmounted(stopProgressSubscription)

  return {
    stopProgressSubscription
  }
}
