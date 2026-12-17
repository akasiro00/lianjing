<template>
  <div class="plugin-summary-bar">
    <div
      v-for="item in items"
      :key="item.label"
      class="plugin-summary-item"
      :class="item.tone ? `plugin-summary-item--${item.tone}` : ''"
    >
      <span>{{ item.label }}</span>
      <strong>{{ item.value }}</strong>
    </div>
  </div>
</template>

<script setup lang="ts">
export interface PluginSummaryItem {
  label: string
  value: string | number
  tone?: 'strong' | 'income' | 'expense'
}

defineProps<{
  items: PluginSummaryItem[]
}>()
</script>
