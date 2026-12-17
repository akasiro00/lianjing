import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import type { RelationshipGraphId, RelationshipNode, RelationshipPathData } from './types'

interface UseRelationshipPathModeOptions {
  caseId: () => RelationshipGraphId
  requestUpdate: () => void
}

const normalizePathResponse = (response: any): RelationshipPathData | null => {
  if (response?.success === false) {
    throw new Error(response.message || '路径计算失败')
  }

  const payload = response?.data || response
  if (!payload || !Array.isArray(payload.nodes) || !Array.isArray(payload.edges)) {
    return null
  }

  return payload
}

export function useRelationshipPathMode(options: UseRelationshipPathModeOptions) {
  const isPathMode = ref(false)
  const pathStart = ref<RelationshipNode | null>(null)
  const pathEnd = ref<RelationshipNode | null>(null)
  const pathData = ref<RelationshipPathData | null>(null)

  const pathStatusText = computed(() => {
    if (!pathStart.value) return '请选择起点'
    if (!pathEnd.value) return `已选起点: ${pathStart.value.name}，请选择终点`
    return '路径计算完成'
  })

  const resetPath = () => {
    pathStart.value = null
    pathEnd.value = null
    pathData.value = null
    options.requestUpdate()
  }

  const handleModeChange = () => {
    resetPath()
  }

  const handlePathSelection = async (node: RelationshipNode) => {
    if (!pathStart.value) {
      pathStart.value = node
      ElMessage.info(`已选择起点: ${node.name}`)
      options.requestUpdate()
      return
    }

    if (pathEnd.value || node.id === pathStart.value.id) return

    pathEnd.value = node
    ElMessage.info(`已选择终点: ${node.name}，正在计算路径...`)

    try {
      const response = await window.electronAPI.profile.findPath(
        options.caseId(),
        Number(pathStart.value.id),
        Number(pathEnd.value.id),
      )
      const result = normalizePathResponse(response)

      if (result && result.nodes.length > 0) {
        pathData.value = result
        ElMessage.success('路径计算成功')
      } else {
        pathEnd.value = null
        ElMessage.warning('未找到路径')
      }
    } catch (error) {
      console.error('Failed to find relationship path:', error)
      pathEnd.value = null
      ElMessage.error('路径计算失败')
    } finally {
      options.requestUpdate()
    }
  }

  return {
    isPathMode,
    pathStart,
    pathEnd,
    pathData,
    pathStatusText,
    resetPath,
    handleModeChange,
    handlePathSelection,
  }
}
