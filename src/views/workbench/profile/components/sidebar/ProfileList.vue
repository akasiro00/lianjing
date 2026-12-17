<template>
  <div class="profile-subject-list">
    <div v-if="loading" class="profile-list-state">加载中...</div>
    <div v-else-if="profiles.length === 0" class="profile-list-state">暂无档案数据</div>
    <template v-else>
      <ProfileListItem
        v-for="profile in profiles"
        :key="profile.id"
        :profile="profile"
        :entity-type="entityType"
        :active="currentProfileId === profile.id"
        :is-selection-mode="isSelectionMode"
        :selected="selectedProfileIds.includes(profile.id)"
        @select="$emit('select', $event)"
        @toggle-profile="$emit('toggle-profile', $event)"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import ProfileListItem from './ProfileListItem.vue'
import type { ProfileSidebarItem } from './types'

defineProps<{
  profiles: ProfileSidebarItem[]
  loading: boolean
  currentProfileId: number | null
  entityType: string
  isSelectionMode: boolean
  selectedProfileIds: number[]
}>()

defineEmits<{
  (e: 'select', id: number): void
  (e: 'toggle-profile', id: number): void
}>()
</script>
