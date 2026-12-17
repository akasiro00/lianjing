<template>
  <div ref="messageListRef" class="ai-chat-message-list">
    <div v-if="messages.length === 0" class="ai-chat-empty">
      <el-icon :size="40" color="#dcdfe6"><ChatDotRound /></el-icon>
      <p>有什么可以帮您？试试问我：</p>
      <div class="ai-chat-suggestions">
        <el-tag @click="$emit('suggest', '帮我分析这个嫌疑人的资金链')">资金链分析</el-tag>
        <el-tag @click="$emit('suggest', '如何排查洗钱行为？')">洗钱排查</el-tag>
        <el-tag @click="$emit('suggest', '总结一下当前的案件线索')">线索总结</el-tag>
      </div>
    </div>

    <div
      v-for="(message, index) in messages"
      :key="index"
      class="ai-chat-message"
      :class="message.role"
    >
      <div class="ai-chat-avatar">
        <el-icon v-if="message.role === 'user'"><User /></el-icon>
        <el-icon v-else><Cpu /></el-icon>
      </div>
      <div class="ai-chat-content">
        <div class="markdown-body" v-html="renderChatMarkdown(message.content)"></div>
        <div v-if="message.loading" class="typing-indicator">
          <span>.</span><span>.</span><span>.</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Cpu, ChatDotRound, User } from '@element-plus/icons-vue'
import type { ChatMessage } from '../composables/useAIChatMessages'
import { renderChatMarkdown } from '../utils/chatMarkdown'

defineProps<{
  messages: ChatMessage[]
}>()

defineEmits<{
  suggest: [text: string]
}>()

const messageListRef = defineModel<HTMLElement | null>('messageListRef', { default: null })
</script>
