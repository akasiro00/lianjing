<template>
  <div class="tool-panel">
    <div class="tool-input-group">
      <label>输入文本</label>
      <textarea
        :value="input"
        rows="4"
        placeholder="请输入要计算的文本..."
        @input="$emit('update:input', ($event.target as HTMLTextAreaElement).value)"
      ></textarea>
    </div>

    <div class="tool-hash-results">
      <div
        v-for="result in hashResults"
        :key="result.label"
        class="tool-hash-row"
      >
        <span class="tool-hash-label">{{ result.label }}</span>
        <input :value="result.value" readonly />
        <button class="tool-btn-copy" @click="$emit('copy', result.value)">复制</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  input: string
  md5: string
  sha1: string
  sha256: string
}>()

defineEmits<{
  'update:input': [value: string]
  copy: [value: string]
}>()

const hashResults = computed(() => [
  { label: 'MD5', value: props.md5 },
  { label: 'SHA1', value: props.sha1 },
  { label: 'SHA256', value: props.sha256 }
])
</script>
