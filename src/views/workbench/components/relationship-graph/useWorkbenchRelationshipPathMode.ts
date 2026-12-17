import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import type { WorkbenchGraphNode } from './types'

interface UseWorkbenchRelationshipPathModeOptions {
  requestUpdate: () => void
}

export function useWorkbenchRelationshipPathMode(options: UseWorkbenchRelationshipPathModeOptions) {
  const isPathMode = ref(false)
  const pathStart = ref<WorkbenchGraphNode | null>(null)
  const pathEnd = ref<WorkbenchGraphNode | null>(null)

  const pathHint = computed(() => {
    if (!pathStart.value) return '请点击选择起点'
    if (!pathEnd.value) return '请点击选择终点'
    return '正在计算中...'
  })

  const togglePathMode = () => {
    isPathMode.value = !isPathMode.value
    pathStart.value = null
    pathEnd.value = null
    options.requestUpdate()
  }

  const handlePathSelection = (node: WorkbenchGraphNode) => {
    if (!pathStart.value) {
      pathStart.value = node
      ElMessage.info('已选择起点: ' + (node.name || node.display_label || node.id))
      options.requestUpdate()
      return
    }

    if (!pathEnd.value && String(node.id) !== String(pathStart.value.id)) {
      pathEnd.value = node
      ElMessage.info('已选择终点: ' + (node.name || node.display_label || node.id) + '，正在计算路径...')
      options.requestUpdate()
    }
  }

  return {
    isPathMode,
    pathStart,
    pathEnd,
    pathHint,
    togglePathMode,
    handlePathSelection,
  }
}
