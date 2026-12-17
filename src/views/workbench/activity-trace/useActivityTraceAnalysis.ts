import { computed, ref, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'
import { buildActivityTracePoints } from './activityTracePoints'
import type { TracePoint, TraceProfile, TraceTimelineEvent } from './types'

type NullableCaseId = number | string | undefined | null

const normalizeList = <T>(result: any): T[] => {
  if (Array.isArray(result)) return result
  if (Array.isArray(result?.data)) return result.data
  if (Array.isArray(result?.items)) return result.items
  if (Array.isArray(result?.data?.items)) return result.data.items
  return []
}

export function useActivityTraceAnalysis(currentCaseId: Ref<NullableCaseId>) {
  const targetName = ref('')
  const dateRange = ref<Array<Date | string>>([])
  const loading = ref(false)
  const mapPoints = ref<TracePoint[]>([])
  const hasData = computed(() => mapPoints.value.length > 0)

  const runAnalysis = async () => {
    const query = targetName.value.trim()
    if (!query) {
      ElMessage.warning('请输入姓名或身份证号')
      return
    }

    if (!currentCaseId.value) {
      ElMessage.warning('请先选择案件')
      return
    }

    loading.value = true
    mapPoints.value = []

    try {
      const searchResult = await window.electronAPI.profile.search(currentCaseId.value, query)
      const profiles = normalizeList<TraceProfile>(searchResult)

      if (profiles.length === 0) {
        ElMessage.warning('未找到相关人员')
        return
      }

      const timelineResult = await window.electronAPI.profile.getTimeline({
        caseId: currentCaseId.value,
        profileId: profiles[0].id
      })
      const timeline = normalizeList<TraceTimelineEvent>(timelineResult)
      const points = buildActivityTracePoints(timeline, profiles[0])

      if (points.length === 0) {
        ElMessage.info('未找到该人员的有效轨迹坐标，请确认数据包含地名信息')
        return
      }

      mapPoints.value = points
      ElMessage.success(`找到 ${points.length} 个轨迹点`)
    } catch (error) {
      logger.error('Trace analysis failed', error)
      ElMessage.error('分析失败')
    } finally {
      loading.value = false
    }
  }

  const loadDemoData = () => {
    ElMessage.success('已加载演示数据')
  }

  return {
    targetName,
    dateRange,
    loading,
    hasData,
    mapPoints,
    runAnalysis,
    loadDemoData
  }
}
