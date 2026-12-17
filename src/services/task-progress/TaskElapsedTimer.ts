import { formatElapsedTime } from './taskProgressUtils'

export class TaskElapsedTimer {
  private timerInterval: number | null = null

  start(onTick: (elapsedTime: string) => void) {
    this.stop()
    const startTime = Date.now()

    this.timerInterval = window.setInterval(() => {
      onTick(formatElapsedTime(Date.now() - startTime))
    }, 1000)
  }

  stop() {
    if (!this.timerInterval) return
    clearInterval(this.timerInterval)
    this.timerInterval = null
  }
}
