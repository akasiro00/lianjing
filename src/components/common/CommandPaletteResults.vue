<template>
  <div class="command-palette-results">
    <div
      v-for="(item, index) in items"
      :key="`${item.title}-${index}`"
      class="command-palette-item"
      :class="{ active: index === activeIndex }"
      @click="$emit('select', item)"
      @mouseenter="$emit('hover', index)"
    >
      <div class="command-palette-item__icon">
        <component :is="item.icon" v-if="item.icon" />
        <span v-else class="command-palette-fallback-icon">&gt;</span>
      </div>
      <div class="command-palette-item__content">
        <div class="command-palette-item__title">{{ item.title }}</div>
        <div v-if="item.subtitle" class="command-palette-item__subtitle">
          {{ item.subtitle }}
        </div>
      </div>
      <div v-if="item.shortcut" class="command-palette-item__shortcut">
        {{ item.shortcut }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CommandItem } from './useCommandPalette'

defineProps<{
  items: CommandItem[]
  activeIndex: number
}>()

defineEmits<{
  select: [item: CommandItem]
  hover: [index: number]
}>()
</script>
