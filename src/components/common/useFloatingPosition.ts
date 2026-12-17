import { nextTick, onMounted, onUnmounted, ref, watch, type Ref } from 'vue'

interface UseFloatingPositionOptions {
  visible: () => boolean
  x: () => number
  y: () => number
  fallbackWidth?: number
  fallbackHeight?: number
  margin?: number
  watchSources?: () => unknown[]
}

export function useFloatingPosition(
  elementRef: Ref<HTMLElement | null>,
  {
    visible,
    x,
    y,
    fallbackWidth = 240,
    fallbackHeight = 320,
    margin = 8,
    watchSources = () => [],
  }: UseFloatingPositionOptions,
) {
  const position = ref({ x: 0, y: 0 })

  const updatePosition = async () => {
    if (!visible()) return

    position.value = { x: x(), y: y() }
    await nextTick()

    const element = elementRef.value
    if (!element) return

    const width = element.offsetWidth || fallbackWidth
    const height = element.offsetHeight || fallbackHeight
    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight
    let nextX = x()
    let nextY = y()

    if (nextX + width + margin > viewportWidth) {
      const flippedX = x() - width
      nextX = flippedX >= margin ? flippedX : Math.max(margin, viewportWidth - width - margin)
    }

    if (nextY + height + margin > viewportHeight) {
      const flippedY = y() - height
      nextY = flippedY >= margin ? flippedY : Math.max(margin, viewportHeight - height - margin)
    }

    position.value = {
      x: Math.max(margin, nextX),
      y: Math.max(margin, nextY),
    }
  }

  watch(
    () => [visible(), x(), y(), ...watchSources()],
    () => {
      void updatePosition()
    },
    { immediate: true },
  )

  onMounted(() => {
    window.addEventListener('resize', updatePosition)
  })

  onUnmounted(() => {
    window.removeEventListener('resize', updatePosition)
  })

  return {
    position,
    updatePosition,
  }
}
