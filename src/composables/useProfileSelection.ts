import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'
import { getSingleQueryValue } from '@/utils/routeQuery'

export function useProfileSelection(
  profiles: any,
  loadProfiles: () => Promise<void>,
  selectProfile: (id: number) => void,
) {
  const route = useRoute()
  const caseId = computed(() => Number(getSingleQueryValue(route.query.caseId) || 0))
  const isSelectionMode = ref(false)
  const selectedProfileIds = ref<number[]>([])
  const mergeDialogVisible = ref(false)
  const mergeTargetId = ref<number | null>(null)
  const merging = ref(false)

  const selectedProfilesForMerge = computed(() => {
    return profiles.value.filter((profile: any) => selectedProfileIds.value.includes(profile.id))
  })

  const toggleSelectionMode = () => {
    isSelectionMode.value = !isSelectionMode.value
    selectedProfileIds.value = []
  }

  const toggleProfileSelection = (id: number) => {
    const index = selectedProfileIds.value.indexOf(id)
    if (index > -1) {
      selectedProfileIds.value.splice(index, 1)
      return
    }

    selectedProfileIds.value.push(id)
  }

  const handleBatchMerge = () => {
    if (selectedProfileIds.value.length < 2) {
      ElMessage.warning('请至少选择两个档案进行合并')
      return
    }

    mergeTargetId.value = selectedProfileIds.value[0]
    mergeDialogVisible.value = true
  }

  const confirmMerge = async (targetId?: number) => {
    const targetProfileId = targetId || mergeTargetId.value
    if (!targetProfileId) {
      ElMessage.warning('请选择一个主档案')
      return
    }

    const sourceIds = selectedProfileIds.value.filter(id => id !== targetProfileId)
    if (sourceIds.length === 0) {
      ElMessage.warning('没有其他档案可以合并到主档案')
      return
    }

    if (!caseId.value) {
      ElMessage.error('无法获取案件ID')
      return
    }

    merging.value = true
    try {
      const result: any = await window.electronAPI.profile.merge(caseId.value, targetProfileId, sourceIds)
      if (result.success) {
        ElMessage.success('合并成功')
        mergeDialogVisible.value = false
        isSelectionMode.value = false
        selectedProfileIds.value = []
        await loadProfiles()
        selectProfile(targetProfileId)
        return
      }

      ElMessage.error(`合并失败: ${result.message || '未知错误'}`)
    } catch (error: any) {
      logger.error('合并异常:', error)
      ElMessage.error(`合并异常: ${error.message || '未知错误'}`)
    } finally {
      merging.value = false
    }
  }

  return {
    isSelectionMode,
    selectedProfileIds,
    mergeDialogVisible,
    mergeTargetId,
    merging,
    selectedProfilesForMerge,
    toggleSelectionMode,
    toggleProfileSelection,
    handleBatchMerge,
    confirmMerge,
  }
}
