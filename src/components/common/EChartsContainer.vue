<template>
  <div
    ref="chartRef"
    class="echarts-container"
    :style="{ width, height }"
  ></div>
</template>

<script setup lang="ts">
import { ref, toRef } from 'vue'
import type { EChartsOption } from 'echarts'
import { useEChartsContainerChart } from './useEChartsContainerChart'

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

const chartRef = ref<HTMLElement | null>(null)

const { getInstance, resize } = useEChartsContainerChart({
  chartRef,
  options: toRef(props, 'options'),
  theme: toRef(props, 'theme'),
})

defineExpose({
  getInstance,
  resize,
})
</script>
