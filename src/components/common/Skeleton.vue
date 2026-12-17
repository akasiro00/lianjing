<template>
  <div class="skeleton" :style="style">
    <div v-if="animated" class="skeleton-shimmer"></div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps({
  width: {
    type: [String, Number],
    default: '100%'
  },
  height: {
    type: [String, Number],
    default: '1em'
  },
  borderRadius: {
    type: String,
    default: '4px'
  },
  animated: {
    type: Boolean,
    default: true
  },
  variant: {
    type: String as () => 'text' | 'circle' | 'rect',
    default: 'text'
  }
});

const style = computed(() => {
  const w = typeof props.width === 'number' ? `${props.width}px` : props.width;
  const h = typeof props.height === 'number' ? `${props.height}px` : props.height;
  const r = props.variant === 'circle' ? '50%' : props.borderRadius;

  return {
    width: w,
    height: h,
    borderRadius: r
  };
});
</script>
