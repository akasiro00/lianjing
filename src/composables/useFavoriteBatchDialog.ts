import { ref, shallowRef } from 'vue'
import { ElMessage } from 'element-plus'
import type { FavoriteBatchRequest } from '../../electron/common/types'
import {
  addFavoriteBatch,
  checkFavoriteDuplicates,
  type FavoriteConfirmPayload,
} from './useDataFavorites'

function buildResultMessage(result: { inserted: number; updated: number; skipped: number }) {
  const parts: string[] = []
  if (result.inserted > 0) parts.push(`新增 ${result.inserted} 条`)
  if (result.updated > 0) parts.push(`更新 ${result.updated} 条`)
  if (result.skipped > 0) parts.push(`跳过 ${result.skipped} 条`)
  return parts.length > 0 ? parts.join('，') : '没有需要变更的收藏'
}

export function useFavoriteBatchDialog(onSuccess?: () => void | Promise<void>) {
  const favoriteDialogVisible = ref(false)
  const favoriteDuplicateCount = ref(0)
  const favoriteTotal = ref(0)
  const favoriteSubmitting = ref(false)
  const pendingFavoriteRequest = shallowRef<FavoriteBatchRequest | null>(null)

  const openFavoriteDialog = async (request: FavoriteBatchRequest) => {
    try {
      const check = await checkFavoriteDuplicates(request)
      if (check.total <= 0) {
        ElMessage.warning('当前没有可收藏的流水')
        return
      }

      pendingFavoriteRequest.value = request
      favoriteTotal.value = check.total
      favoriteDuplicateCount.value = check.duplicateCount
      favoriteDialogVisible.value = true
    } catch (error: any) {
      ElMessage.error(error?.message || '检查收藏重复数据失败')
    }
  }

  const handleFavoriteConfirm = async ({ comment, duplicateMode }: FavoriteConfirmPayload) => {
    if (!pendingFavoriteRequest.value) return

    favoriteSubmitting.value = true
    try {
      const result = await addFavoriteBatch({
        ...pendingFavoriteRequest.value,
        comment,
        duplicateMode,
      })
      ElMessage.success(`收藏完成：${buildResultMessage(result)}`)
      favoriteDialogVisible.value = false
      await onSuccess?.()
    } catch (error: any) {
      ElMessage.error(error?.message || '收藏数据失败')
    } finally {
      favoriteSubmitting.value = false
    }
  }

  return {
    favoriteDialogVisible,
    favoriteDuplicateCount,
    favoriteTotal,
    favoriteSubmitting,
    openFavoriteDialog,
    handleFavoriteConfirm,
  }
}
