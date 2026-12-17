<template>
  <div class="profile-sidebar">
    <ProfileSidebarHeader
      :total="total"
      :is-selection-mode="isSelectionMode"
      :selected-profile-ids="selectedProfileIds"
      @toggle-selection="$emit('toggle-selection')"
      @batch-merge="$emit('batch-merge')"
      @refresh="$emit('refresh')"
    />

    <ProfileEntityTabs
      :entity-type="entityType"
      @update:entityType="$emit('update:entityType', $event)"
    />

    <ProfileList
      :profiles="profiles"
      :loading="loading"
      :current-profile-id="currentProfileId"
      :entity-type="entityType"
      :is-selection-mode="isSelectionMode"
      :selected-profile-ids="selectedProfileIds"
      @select="$emit('select', $event)"
      @toggle-profile="$emit('toggle-profile', $event)"
    />

    <ProfileSidebarPagination
      :page="page"
      :page-size="pageSize"
      :total="total"
      @prev-page="$emit('prev-page')"
      @next-page="$emit('next-page')"
    />
  </div>
</template>

<script setup lang="ts">
import ProfileEntityTabs from './sidebar/ProfileEntityTabs.vue'
import ProfileList from './sidebar/ProfileList.vue'
import ProfileSidebarHeader from './sidebar/ProfileSidebarHeader.vue'
import ProfileSidebarPagination from './sidebar/ProfileSidebarPagination.vue'
import type { ProfileSidebarItem } from './sidebar/types'

defineProps<{
  profiles: ProfileSidebarItem[]
  loading: boolean
  currentProfileId: number | null
  entityType: string
  page: number
  pageSize: number
  total: number
  isSelectionMode: boolean
  selectedProfileIds: number[]
}>()

defineEmits<{
  (e: 'update:entityType', value: string): void
  (e: 'refresh'): void
  (e: 'select', id: number): void
  (e: 'toggle-selection'): void
  (e: 'toggle-profile', id: number): void
  (e: 'batch-merge'): void
  (e: 'prev-page'): void
  (e: 'next-page'): void
}>()
</script>
