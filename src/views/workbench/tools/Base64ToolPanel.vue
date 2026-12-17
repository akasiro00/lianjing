<template>
  <div class="tool-panel">
    <div class="tool-split-view">
      <div class="tool-half">
        <label>原文 (Text)</label>
        <textarea
          :value="text"
          rows="10"
          placeholder="输入文本..."
          @input="$emit('update:text', ($event.target as HTMLTextAreaElement).value)"
        ></textarea>
      </div>
      <div class="tool-actions">
        <button class="tool-btn-primary" @click="$emit('encode')">编码 &gt;&gt;</button>
        <button class="tool-btn-primary" @click="$emit('decode')">&lt;&lt; 解码</button>
      </div>
      <div class="tool-half">
        <label>Base64</label>
        <textarea
          :value="code"
          rows="10"
          placeholder="Base64 编码..."
          @input="$emit('update:code', ($event.target as HTMLTextAreaElement).value)"
        ></textarea>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  text: string
  code: string
}>()

defineEmits<{
  'update:text': [value: string]
  'update:code': [value: string]
  encode: []
  decode: []
}>()
</script>
