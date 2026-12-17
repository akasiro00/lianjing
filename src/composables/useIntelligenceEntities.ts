/**
 * @file useIntelligenceEntities.ts
 * @description 情报中心 — 实体管理 composable
 *
 * 包含：实体加载、搜索过滤、画像生成、选择处理、时间轴
 */

import { ref, computed, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'
import { useIntelligenceMerge } from './intelligence/useIntelligenceMerge'
import { useIntelligenceNavigation, type IntelligenceEmitFn } from './intelligence/useIntelligenceNavigation'

export function useIntelligenceEntities(
    caseId: Ref<string | number>,
    emit: IntelligenceEmitFn,
) {
    const entities = ref<any[]>([])
    const searchQuery = ref('')
    const loading = ref(false)
    const graphData = ref<{ nodes: any[]; edges: any[] }>({ nodes: [], edges: [] })
    const selectedEntity = ref<any>(null)
    const timelineData = ref<any[]>([])
    const drawerVisible = ref(false)
    const progress = ref({ percent: 0, message: '准备中...' })

    // ── Computed ────────────────────────

    const filteredEntities = computed(() => {
        if (!searchQuery.value) return entities.value
        const lowerQuery = searchQuery.value.toLowerCase()
        return entities.value.filter(e => {
            if (e.name && e.name.toLowerCase().includes(lowerQuery)) return true
            if (e.id_card && e.id_card.toLowerCase().includes(lowerQuery)) return true
            if (e.phones) {
                if (typeof e.phones === 'string' && e.phones.includes(lowerQuery)) return true
                if (Array.isArray(e.phones) && e.phones.some((p: string) => p.includes(lowerQuery))) return true
            }
            return false
        })
    })

    // ── 方法 ────────────────────────────

    const loadData = async () => {
        try {
            logger.debug('[IntelligenceCenter] Loading profile data...')
            const entityWrapper = await window.electronAPI.profile.getEntities(caseId.value)
            entities.value = entityWrapper.data || []

            const graphWrapper = await window.electronAPI.profile.getGraph(caseId.value)
            graphData.value = graphWrapper.data || { nodes: [], edges: [] }
        } catch (error) {
            logger.error('Failed to load profile data:', error)
        }
    }

    const buildProfile = async () => {
        loading.value = true
        progress.value = { percent: 0, message: '开始生成...' }

        const cleanup = window.electronAPI.profile.onProgress((data: any) => {
            progress.value = data
        })

        try {
            const res = await window.electronAPI.profile.build(caseId.value)
            if (!res.success) throw new Error(res.message)
            await loadData()
            ElMessage.success('画像生成完成')
        } catch (error: any) {
            ElMessage.error('画像生成失败: ' + (error.message || '未知错误'))
        } finally {
            loading.value = false
            cleanup()
        }
    }

    const handleSelect = async (arg: any) => {
        const id = (arg && typeof arg === 'object' && arg.id) ? arg.id : arg
        if (!id) return

        selectedEntity.value = entities.value.find(e => String(e.id) === String(id))

        if (selectedEntity.value) {
            drawerVisible.value = true
            try {
                const timelineWrapper = await window.electronAPI.profile.getTimeline({
                    caseId: caseId.value,
                    profileId: id,
                })
                timelineData.value = timelineWrapper.data || []
            } catch (error: any) {
                logger.error('[IntelligenceCenter] Failed to load timeline:', error)
                ElMessage.error('无法加载时间轴数据: ' + error.message)
            }
        }
    }

    const focusEntity = (item: any) => {
        selectedEntity.value = item
        drawerVisible.value = true
        handleSelect(item.id)
    }

    const formatProgress = (percentage: number) => {
        return percentage === 100 ? '完成' : `${percentage}%`
    }

    const navigation = useIntelligenceNavigation(emit)
    const mergeState = useIntelligenceMerge(caseId, entities, loadData)

    return {
        entities,
        searchQuery,
        loading,
        graphData,
        selectedEntity,
        timelineData,
        drawerVisible,
        progress,
        filteredEntities,
        ...mergeState,
        loadData,
        buildProfile,
        handleSelect,
        focusEntity,
        formatProgress,
        ...navigation,
    }
}
