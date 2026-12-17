import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { logger } from '@/utils/logger'
import { getSingleQueryValue } from '@/utils/routeQuery'

interface ProfileGraphData {
  nodes: any[]
  edges: any[]
}

export function useProfileData() {
  const route = useRoute()
  const caseId = computed(() => Number(getSingleQueryValue(route.query.caseId) || 0))
  const profiles = ref<any[]>([])
  const currentProfileId = ref<number | null>(null)
  const currentProfile = ref<any>(null)
  const loading = ref(false)
  const entityType = ref('person')
  const page = ref(1)
  const pageSize = ref(20)
  const total = ref(0)
  const graphData = ref<ProfileGraphData>({ nodes: [], edges: [] })
  const timelineData = ref<any[]>([])

  const loadProfiles = async (keyword = '') => {
    if (!caseId.value) return

    loading.value = true
    try {
      const result: any = await window.electronAPI.profile.list(
        caseId.value,
        page.value,
        pageSize.value,
        entityType.value,
        keyword,
      )

      if (result.success) {
        profiles.value = result.items || result.data?.items || []
        total.value = result.total || result.data?.total || 0

        if (profiles.value.length > 0 && !currentProfileId.value) {
          await selectProfile(profiles.value[0].id)
        } else if (profiles.value.length === 0) {
          resetCurrentProfile()
        }
      }
    } catch (error) {
      logger.error('Failed to load profiles', error)
    } finally {
      loading.value = false
    }
  }

  const selectProfile = async (id: number) => {
    currentProfileId.value = id
    if (!caseId.value) return

    try {
      const result: any = await window.electronAPI.profile.get(caseId.value, id)
      if (result.success) {
        currentProfile.value = result.data
        await loadExtraData(id)
      }
    } catch (error) {
      logger.error('Failed to get profile', error)
    }
  }

  const loadExtraData = async (id: number) => {
    if (!caseId.value) return

    try {
      const graphRes: any = await window.electronAPI.data.getProfileGraph({
        caseId: caseId.value,
        profileId: id,
      })
      if (graphRes.success) {
        graphData.value = graphRes.data || { nodes: [], edges: [] }
      }

      const timelineRes: any = await window.electronAPI.profile.getTimeline({
        caseId: caseId.value,
        profileId: id,
      })
      timelineData.value = timelineRes.data || []
    } catch (error) {
      logger.error('Failed to load extra data', error)
    }
  }

  const handleExpandNode = async (nodeId: string) => {
    if (!caseId.value) return

    try {
      const result: any = await window.electronAPI.data.getProfileGraph({
        caseId: caseId.value,
        profileId: Number(nodeId),
      })

      if (result.success && result.data) {
        mergeGraphData(result.data)
      }
    } catch (error) {
      logger.error('Expand failed:', error)
    }
  }

  const prevPage = () => {
    if (page.value <= 1) return

    page.value--
    void loadProfiles()
  }

  const nextPage = () => {
    if (page.value >= Math.ceil(total.value / pageSize.value)) return

    page.value++
    void loadProfiles()
  }

  const resetCurrentProfile = () => {
    currentProfileId.value = null
    currentProfile.value = null
    graphData.value = { nodes: [], edges: [] }
    timelineData.value = []
  }

  const mergeGraphData = (nextGraph: ProfileGraphData) => {
    const existingNodeIds = new Set(graphData.value.nodes.map((node: any) => node.id))
    const existingEdgeKeys = new Set(graphData.value.edges.map((edge: any) => `${edge.source}-${edge.target}`))

    const newNodes = (nextGraph.nodes || []).filter((node: any) => !existingNodeIds.has(node.id))
    const newEdges = (nextGraph.edges || []).filter((edge: any) => !existingEdgeKeys.has(`${edge.source}-${edge.target}`))

    if (newNodes.length > 0 || newEdges.length > 0) {
      graphData.value = {
        nodes: [...graphData.value.nodes, ...newNodes],
        edges: [...graphData.value.edges, ...newEdges],
      }
    }
  }

  watch(() => route.query.caseId, () => {
    profiles.value = []
    resetCurrentProfile()
    page.value = 1
    void loadProfiles()
  })

  return {
    profiles,
    currentProfileId,
    currentProfile,
    loading,
    entityType,
    page,
    pageSize,
    total,
    graphData,
    timelineData,
    loadProfiles,
    selectProfile,
    prevPage,
    nextPage,
    handleExpandNode,
  }
}
