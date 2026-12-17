<template>
  <div class="profile-info-card">
    <div class="profile-info-card-title">
      <span>{{ title }}</span>
      <span v-if="showCount" class="profile-info-count">{{ count }}</span>
    </div>

    <div class="profile-info-card-body" :class="{ expanded }">
      <div v-if="empty" class="profile-info-empty-text">{{ emptyText }}</div>
      <div v-else class="profile-info-list">
        <slot />
      </div>
    </div>

    <div v-if="showFooter" class="profile-info-card-footer">
      <button class="profile-info-expand-btn" @click="$emit('toggle')">
        {{ expanded ? '收起' : '查看更多' }}
        <span class="profile-info-arrow" :class="{ up: expanded }">▼</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  title: string
  count?: number
  expanded?: boolean
  empty?: boolean
  emptyText?: string
  showCount?: boolean
  showFooter?: boolean
}>(), {
  count: 0,
  expanded: false,
  empty: false,
  emptyText: '无记录',
  showCount: true,
  showFooter: false,
})

defineEmits<{
  toggle: []
}>()
</script>
