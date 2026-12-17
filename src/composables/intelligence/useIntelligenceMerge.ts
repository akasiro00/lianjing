import { computed, ref, type Ref } from 'vue'
import { ElMessage } from 'element-plus'

export function useIntelligenceMerge(
  caseId: Ref<string | number>,
  entities: Ref<any[]>,
  reloadEntities: () => Promise<void>,
) {
  const isSelectionMode = ref(false)
  const selectedEntityIds = ref<number[]>([])
  const mergeDialogVisible = ref(false)
  const merging = ref(false)

  const selectedEntitiesForMerge = computed(() => {
    return entities.value.filter(entity => selectedEntityIds.value.includes(entity.id))
  })

  const toggleSelectionMode = () => {
    isSelectionMode.value = !isSelectionMode.value
    selectedEntityIds.value = []
  }

  const toggleEntitySelection = (id: number) => {
    const index = selectedEntityIds.value.indexOf(id)
    if (index > -1) {
      selectedEntityIds.value.splice(index, 1)
      return
    }

    selectedEntityIds.value.push(id)
  }

  const confirmMerge = async (targetId: number) => {
    const sourceIds = selectedEntityIds.value.filter(id => id !== targetId)
    if (sourceIds.length === 0) return

    merging.value = true
    try {
      const res = await window.electronAPI.profile.merge(Number(caseId.value), targetId, sourceIds)
      if (res.success) {
        ElMessage.success('合并成功')
        mergeDialogVisible.value = false
        isSelectionMode.value = false
        selectedEntityIds.value = []
        await reloadEntities()
      } else {
        ElMessage.error('合并失败: ' + res.message)
      }
    } catch (error: any) {
      ElMessage.error('合并异常: ' + error.message)
    } finally {
      merging.value = false
    }
  }

  return {
    isSelectionMode,
    selectedEntityIds,
    mergeDialogVisible,
    merging,
    selectedEntitiesForMerge,
    toggleSelectionMode,
    toggleEntitySelection,
    confirmMerge,
  }
}
