import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { logger } from '@/utils/logger'
import { getSingleQueryValue } from '@/utils/routeQuery'
import { useProfileData } from '@/composables/useProfileData'
import { useProfileSelection } from '@/composables/useProfileSelection'
import { getProfileLinkedDataTableName } from '../utils/profileLinkedData'
import { useProfileActions } from './useProfileActions'

export interface ProfileViewProps {
  id?: number | string
}

export function useProfileWorkspaceController(props: Readonly<ProfileViewProps>) {
  const route = useRoute()
  const currentTab = ref('info')
  const manageDrawerVisible = ref(false)
  const currentCaseId = computed(() => Number(getSingleQueryValue(route.query.caseId) || 0))

  const profileData = useProfileData()
  const profileSelection = useProfileSelection(
    profileData.profiles,
    profileData.loadProfiles,
    profileData.selectProfile,
  )
  const profileActions = useProfileActions({
    currentProfile: profileData.currentProfile,
  })

  const handleEntityTypeUpdate = (value: string) => {
    profileData.entityType.value = value
    void profileData.loadProfiles()
  }

  const handleSearch = (keyword: string) => {
    profileActions.handleSearch(keyword, profileData.loadProfiles)
  }

  watch(() => props.id, newId => {
    if (!newId) return

    logger.info(`[ProfileView] Switching to profile #${newId}`)
    void profileData.selectProfile(Number(newId))
  }, { immediate: true })

  onMounted(() => {
    void profileData.loadProfiles()
  })

  return {
    currentTab,
    manageDrawerVisible,
    currentCaseId,
    getTableDisplayName: getProfileLinkedDataTableName,
    ...profileData,
    ...profileSelection,
    ...profileActions,
    handleEntityTypeUpdate,
    handleSearch,
  }
}
