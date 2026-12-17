<template>
  <section class="case-form-section">
    <h3 class="case-form-section-title">
      <span class="case-section-indicator"></span>
      {{ title }}
    </h3>
    <slot />
  </section>
</template>

<script setup lang="ts">
defineProps<{
  title: string
}>()
</script>
