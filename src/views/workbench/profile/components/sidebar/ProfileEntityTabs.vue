<template>
  <div class="profile-entity-tabs">
    <button
      :class="{ active: entityType === 'person' }"
      @click="$emit('update:entityType', 'person')"
    >
      👤 个人
    </button>
    <button
      :class="{ active: entityType === 'company' }"
      @click="$emit('update:entityType', 'company')"
    >
      🏢 企业
    </button>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  entityType: string
}>()

defineEmits<{
  (e: 'update:entityType', value: string): void
}>()
</script>
