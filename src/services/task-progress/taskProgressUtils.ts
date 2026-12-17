export function clampProgress(progress: number) {
  return Math.min(100, Math.max(0, progress))
}

export function formatElapsedTime(ms: number) {
  const seconds = Math.floor(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m ${seconds % 60}s`
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`
  }
  return `${seconds}s`
}

export function generateTaskId() {
  return `task_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`
}

export function normalizeTaskError(error: Error | string) {
  return typeof error === 'string' ? error : error.message
}
