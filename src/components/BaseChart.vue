<template>
  <EChartsContainer
    ref="containerRef"
    :options="props.options"
    :width="props.width"
    :height="props.height"
    :theme="props.theme"
  />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { EChartsOption } from 'echarts'
import EChartsContainer from './common/EChartsContainer.vue'

const props = withDefaults(defineProps<{
  options: EChartsOption
  width?: string
  height?: string
  theme?: string
}>(), {
  width: '100%',
  height: '400px',
  theme: '',
})

const containerRef = ref<InstanceType<typeof EChartsContainer> | null>(null)

defineExpose({
  resize: () => containerRef.value?.resize(),
  getInstance: () => containerRef.value?.getInstance(),
})
</script>
