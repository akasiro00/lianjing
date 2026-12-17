<template>
  <div
    class="profile-subject-item"
    :class="{ active }"
    @click="handleClick"
  >
    <div v-if="isSelectionMode" class="profile-checkbox-wrapper">
      <input
        type="checkbox"
        :checked="selected"
        @click.stop
        @change="$emit('toggle-profile', profile.id)"
      />
    </div>

    <div class="profile-subject-avatar">{{ getEntityAvatar(entityType) }}</div>
    <div class="profile-subject-info">
      <div class="profile-subject-name">{{ profile.name || '未知' }}</div>
      <div v-if="profile.id_card" class="profile-subject-id">
        {{ maskIdCard(profile.id_card) }}
      </div>
      <div v-else-if="profile.credit_code" class="profile-subject-id">
        {{ profile.credit_code }}
      </div>
      <div class="profile-subject-meta">
        <span v-if="profile.phones?.length">📱 {{ profile.phones.length }}</span>
        <span v-if="profile.accounts?.length">💳 {{ profile.accounts.length }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ProfileSidebarItem } from './types'
import { getEntityAvatar, maskIdCard } from './profileSidebarUtils'

const props = defineProps<{
  profile: ProfileSidebarItem
  entityType: string
  active: boolean
  isSelectionMode: boolean
  selected: boolean
}>()

const emit = defineEmits<{
  (e: 'select', id: number): void
  (e: 'toggle-profile', id: number): void
}>()

const handleClick = () => {
  if (props.isSelectionMode) {
    emit('toggle-profile', props.profile.id)
  } else {
    emit('select', props.profile.id)
  }
}
</script>
