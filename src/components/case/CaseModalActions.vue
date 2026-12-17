<template>
  <div class="case-form-actions">
    <button type="button" class="case-btn-cancel" @click="$emit('cancel')">
      {{ cancelLabel }}
    </button>
    <button type="submit" class="case-btn-save" :disabled="disabled || loading">
      {{ loading ? loadingLabel : submitLabel }}
    </button>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  loading: boolean
  disabled?: boolean
  cancelLabel?: string
  submitLabel: string
  loadingLabel: string
}>(), {
  disabled: false,
  cancelLabel: '取消'
})

defineEmits<{
  cancel: []
}>()
</script>
