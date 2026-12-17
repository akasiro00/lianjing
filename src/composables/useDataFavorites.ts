import { computed, isRef, onMounted, onUnmounted, ref, toRaw, unref, watch, type MaybeRef } from 'vue'
import type {
  FavoriteBatchRequest,
  FavoriteCheckResult,
  FavoriteDuplicateMode,
  FavoriteMapItem,
} from '../../electron/common/types'

export const DATA_FAVORITES_CHANGED_EVENT = 'data-favorites-changed'

export interface FavoriteConfirmPayload {
  comment: string
  duplicateMode: FavoriteDuplicateMode
}

export function notifyFavoritesChanged(caseId: string | number, targetTable: string) {
  window.dispatchEvent(new CustomEvent(DATA_FAVORITES_CHANGED_EVENT, {
    detail: { caseId: String(caseId), targetTable },
  }))
}

export function getFavoriteRowId(row: any) {
  return String(row?._result_id || row?.id || row?.row_index || '').trim()
}

export function getFavoriteRowIds(rows: any[]) {
  return Array.from(new Set((rows || []).map(getFavoriteRowId).filter(Boolean)))
}

function uniqueStrings(values: Array<string | number | undefined | null>) {
  return Array.from(new Set(values.map(value => String(value ?? '').trim()).filter(Boolean)))
}

function toCloneableValue(value: unknown, seen = new WeakSet<object>()): any {
  const unwrapped = isRef(value) ? unref(value) : value
  const rawValue = toRaw(unwrapped as any)

  if (rawValue === null) return null

  const valueType = typeof rawValue
  if (valueType === 'string' || valueType === 'number' || valueType === 'boolean') {
    return rawValue
  }
  if (valueType === 'bigint') return rawValue.toString()
  if (valueType === 'undefined' || valueType === 'function' || valueType === 'symbol') {
    return undefined
  }

  if (rawValue instanceof Date) return rawValue.toISOString()

  if (Array.isArray(rawValue)) {
    return rawValue
      .map(item => toCloneableValue(item, seen))
      .filter(item => item !== undefined)
  }

  if (rawValue instanceof Set) {
    return Array.from(rawValue)
      .map(item => toCloneableValue(item, seen))
      .filter(item => item !== undefined)
  }

  if (rawValue instanceof Map) {
    const mapRecord: Record<string, unknown> = {}
    rawValue.forEach((mapValue, mapKey) => {
      const safeKey = String(mapKey ?? '').trim()
      if (!safeKey) return
      const safeValue = toCloneableValue(mapValue, seen)
      if (safeValue !== undefined) mapRecord[safeKey] = safeValue
    })
    return mapRecord
  }

  if (valueType === 'object') {
    if (seen.has(rawValue as object)) return undefined
    seen.add(rawValue as object)

    const record: Record<string, unknown> = {}
    Object.entries(rawValue as Record<string, unknown>).forEach(([key, item]) => {
      const safeValue = toCloneableValue(item, seen)
      if (safeValue !== undefined) record[key] = safeValue
    })
    seen.delete(rawValue as object)
    return record
  }

  return undefined
}

function getRequestRows(request: FavoriteBatchRequest) {
  return Array.isArray(request.rows) ? request.rows : []
}

export function buildFavoriteIpcRequest(request: FavoriteBatchRequest): FavoriteBatchRequest {
  const safeRequest = toCloneableValue(request) as FavoriteBatchRequest
  const rows = getRequestRows(request)
  const rowIds = getFavoriteRowIds(rows)
  const targetIds = uniqueStrings([...(request.targetIds || []), ...rowIds])

  if (targetIds.length > 0) {
    safeRequest.targetIds = targetIds
    delete safeRequest.rows
  } else if (rows.length > 0) {
    safeRequest.rows = (toCloneableValue(rows) || [])
      .filter((row: unknown) => row && typeof row === 'object' && !Array.isArray(row))
  }

  return safeRequest
}

export function useFavoriteMap(
  caseId: MaybeRef<string | number | undefined>,
  targetTable: MaybeRef<string | undefined>,
  targetIds: MaybeRef<Array<string | number>>,
) {
  const favoriteMap = ref<Record<string, FavoriteMapItem>>({})
  const loading = ref(false)

  const normalizedIds = computed(() => {
    return Array.from(new Set((unref(targetIds) || []).map(id => String(id || '').trim()).filter(Boolean)))
  })

  const fetchFavorites = async () => {
    const activeCaseId = unref(caseId)
    const activeTable = String(unref(targetTable) || '').trim()
    const ids = normalizedIds.value

    if (!activeCaseId || !activeTable || ids.length === 0 || !window.electronAPI?.favorite?.getMap) {
      favoriteMap.value = {}
      return
    }

    loading.value = true
    try {
      const response = await window.electronAPI.favorite.getMap({
        caseId: activeCaseId,
        targetTable: activeTable,
        targetIds: ids,
      })
      favoriteMap.value = response?.success ? (response.data || {}) : {}
    } catch (error) {
      console.error('[useFavoriteMap] Fetch failed', error)
      favoriteMap.value = {}
    } finally {
      loading.value = false
    }
  }

  const handleFavoritesChanged = (event: Event) => {
    const detail = (event as CustomEvent).detail || {}
    const activeCaseId = unref(caseId)
    const activeTable = String(unref(targetTable) || '').trim()
    if (String(activeCaseId || '') !== String(detail.caseId || '')) return
    if (activeTable !== detail.targetTable) return
    void fetchFavorites()
  }

  watch(
    () => [String(unref(caseId) || ''), String(unref(targetTable) || ''), normalizedIds.value.join('|')],
    () => void fetchFavorites(),
    { immediate: true },
  )

  onMounted(() => {
    window.addEventListener(DATA_FAVORITES_CHANGED_EVENT, handleFavoritesChanged)
  })

  onUnmounted(() => {
    window.removeEventListener(DATA_FAVORITES_CHANGED_EVENT, handleFavoritesChanged)
  })

  return {
    favoriteMap,
    loading,
    fetchFavorites,
  }
}

export async function checkFavoriteDuplicates(request: FavoriteBatchRequest): Promise<FavoriteCheckResult> {
  const response = await window.electronAPI.favorite.check(buildFavoriteIpcRequest(request))
  if (!response?.success || !response.data) {
    throw new Error(response?.message || '检查收藏重复数据失败')
  }
  return response.data
}

export async function addFavoriteBatch(request: FavoriteBatchRequest) {
  const response = await window.electronAPI.favorite.addBatch(buildFavoriteIpcRequest(request))
  if (!response?.success || !response.data) {
    throw new Error(response?.message || '收藏数据失败')
  }
  notifyFavoritesChanged(request.caseId, request.targetTable)
  return response.data
}
