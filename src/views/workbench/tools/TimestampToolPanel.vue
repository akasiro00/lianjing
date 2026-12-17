<template>
  <div class="tool-panel">
    <div class="tool-input-group">
      <label>当前时间戳 (秒)</label>
      <div class="tool-row">
        <input
          :value="timestamp"
          type="text"
          placeholder="Unix Timestamp"
          @input="$emit('update:timestamp', ($event.target as HTMLInputElement).value)"
        />
        <button class="tool-btn-primary" @click="$emit('convert-timestamp')">转换</button>
        <button class="tool-btn-secondary" @click="$emit('use-current-timestamp')">获取当前</button>
      </div>
      <div v-if="timestampResult" class="tool-result-box">
        {{ timestampResult }}
      </div>
    </div>

    <div class="tool-divider"></div>

    <div class="tool-input-group">
      <label>日期时间</label>
      <div class="tool-row">
        <input
          :value="dateTime"
          type="text"
          placeholder="YYYY-MM-DD HH:mm:ss"
          @input="$emit('update:dateTime', ($event.target as HTMLInputElement).value)"
        />
        <button class="tool-btn-primary" @click="$emit('convert-date')">转换</button>
        <button class="tool-btn-secondary" @click="$emit('use-current-date')">获取当前</button>
      </div>
      <div v-if="dateResult" class="tool-result-box">
        {{ dateResult }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  timestamp: string
  timestampResult: string
  dateTime: string
  dateResult: string
}>()

defineEmits<{
  'update:timestamp': [value: string]
  'update:dateTime': [value: string]
  'convert-timestamp': []
  'convert-date': []
  'use-current-timestamp': []
  'use-current-date': []
}>()
</script>
