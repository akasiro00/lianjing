<template>
  <div 
    v-if="visible"
    ref="pickerRef"
    class="mark-color-picker"
    :style="{ top: `${pickerPosition.y}px`, left: `${pickerPosition.x}px` }"
    @click.stop
    @contextmenu.prevent
  >
    <slot name="header"></slot>
    <div v-show="$slots.header" class="picker-divider"></div>
    <div class="picker-title">标记为...</div>
    <div class="colors-grid">
        <div 
            v-for="color in colors" 
            :key="color.value"
            class="color-item"
            :class="{ active: currentColor === color.value }"
            :style="{ backgroundColor: color.bg, borderColor: color.border }"
            @click="handleSelect(color.value)"
            :title="color.title"
        >
            <span v-if="currentColor === color.value" class="check-icon">✓</span>
        </div>
    </div>
    <div class="picker-divider"></div>
    <div class="picker-action" @click="handleSelect('')">
        <span class="clear-icon">✕</span> 清除标记
    </div>
  </div>
  <!-- Mask to close -->
  <div v-if="visible" class="picker-mask" @click="emit('close')" @contextmenu.prevent="emit('close')"></div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { markColors } from './markColors'
import { useFloatingPosition } from './useFloatingPosition'

const props = defineProps({
    visible: Boolean,
    x: {
        type: Number,
        default: 0
    },
    y: {
        type: Number,
        default: 0
    },
    currentColor: String
})

const emit = defineEmits(['select', 'close'])

const pickerRef = ref<HTMLElement | null>(null)
const colors = markColors
const { position: pickerPosition } = useFloatingPosition(pickerRef, {
    visible: () => props.visible,
    x: () => props.x,
    y: () => props.y,
    fallbackWidth: 150,
    fallbackHeight: 130,
})

const handleSelect = (val: string) => {
    emit('select', val)
    emit('close')
}
</script>
