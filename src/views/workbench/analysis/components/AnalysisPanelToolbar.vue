<template>
  <div class="analysis-panel-toolbar">
    <div class="analysis-panel-title">
      <slot name="title">{{ title }}</slot>
    </div>
    <div class="analysis-panel-controls">
      <slot />
    </div>
  </div>
</template>

<script setup>
defineProps({
  title: {
    type: String,
    required: true
  }
})
</script>
