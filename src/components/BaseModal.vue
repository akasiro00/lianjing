<template>
  <div v-if="show" class="base-modal-overlay" @click.self="$emit('close')">
    <div class="base-modal-content" :style="{ maxWidth: width }">
      <div class="base-modal-header" :style="headerStyle">
        <div class="base-modal-title">
          <span class="base-modal-icon">{{ icon }}</span>
          <h2>{{ title }}</h2>
        </div>
        <span class="base-modal-close-btn" @click="$emit('close')">&times;</span>
      </div>
      <div class="base-modal-body">
        <slot></slot>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  title: {
    type: String,
    required: true
  },
  show: {
    type: Boolean,
    default: false
  },
  icon: {
    type: String,
    default: '📝'
  },
  width: {
    type: String,
    default: '600px'
  },
  headerColor: {
    type: String,
    default: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
  }
})

defineEmits(['close'])

const headerStyle = computed(() => ({
  background: props.headerColor
}))
</script>
