<template>
  <div v-if="total > pageSize" class="profile-sidebar-pagination">
    <button :disabled="page <= 1" @click="$emit('prev-page')">上一页</button>
    <span>{{ page }} / {{ totalPages }}</span>
    <button :disabled="page >= totalPages" @click="$emit('next-page')">下一页</button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  page: number
  pageSize: number
  total: number
}>()

defineEmits<{
  (e: 'prev-page'): void
  (e: 'next-page'): void
}>()

const totalPages = computed(() => Math.ceil(props.total / props.pageSize))
</script>
