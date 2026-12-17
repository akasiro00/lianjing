<template>
  <div class="profile-sidebar-header">
    <div class="profile-sidebar-header-row">
      <div class="profile-sidebar-title">人物档案</div>
      <div class="profile-sidebar-actions">
        <button
          v-if="!isSelectionMode"
          class="profile-sidebar-icon-btn"
          title="批量管理"
          @click="$emit('toggle-selection')"
        >
          📝
        </button>
        <div v-else class="profile-sidebar-batch-actions">
          <button
            class="profile-sidebar-text-btn primary"
            :disabled="selectedProfileIds.length < 2"
            @click="$emit('batch-merge')"
          >
            合并
          </button>
          <button class="profile-sidebar-text-btn" @click="$emit('toggle-selection')">
            取消
          </button>
        </div>
        <button
          class="profile-sidebar-icon-btn"
          title="刷新列表"
          @click="$emit('refresh')"
        >
          🔄
        </button>
      </div>
    </div>
    <div class="profile-sidebar-subtitle">共 {{ total }} 人</div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  total: number
  isSelectionMode: boolean
  selectedProfileIds: number[]
}>()

defineEmits<{
  (e: 'toggle-selection'): void
  (e: 'batch-merge'): void
  (e: 'refresh'): void
}>()
</script>
