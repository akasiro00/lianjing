<template>
  <div class="money-flow-height-control">
    <el-tooltip content="自适应屏幕 (一屏显示)" placement="left">
      <div
        class="money-flow-height-icon auto"
        :class="{ active: modelValue === undefined }"
        @click="$emit('update:modelValue', undefined)"
      >
        ⛶
      </div>
    </el-tooltip>

    <div class="money-flow-height-icon plus" @click="increaseHeight">+</div>
    <el-slider
      v-model="sliderHeight"
      vertical
      height="150px"
      :min="600"
      :max="5000"
      :step="100"
      :show-tooltip="true"
    />
    <div class="money-flow-height-icon minus" @click="decreaseHeight">-</div>
    <div class="money-flow-height-label">高度</div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  modelValue?: number
}>()

const emit = defineEmits<{
  'update:modelValue': [value: number | undefined]
}>()

const sliderHeight = computed({
  get: () => props.modelValue ?? 800,
  set: value => emit('update:modelValue', value),
})

const increaseHeight = () => {
  const current = props.modelValue ?? 800
  emit('update:modelValue', Math.min(5000, current + 200))
}

const decreaseHeight = () => {
  const current = props.modelValue ?? 800
  emit('update:modelValue', Math.max(600, current - 200))
}
</script>
