<template>
  <section v-if="items.length > 0" class="focus-row-strip">
    <span class="focus-row-strip__title">定位流水</span>
    <div class="focus-row-strip__grid">
      <div
        v-for="item in items"
        :key="item.label"
        class="focus-row-strip__item"
      >
        <span>{{ item.label }}</span>
        <strong :title="item.value">{{ item.value }}</strong>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { FocusRowItem } from '../utils/bankTransactionFocus'

defineProps<{
  items: FocusRowItem[]
}>()
</script>
