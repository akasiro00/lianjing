<template>
  <div class="ai-chat-panel">
    <div class="ai-chat-header">
      <div class="ai-chat-header-title">
        <el-icon><Cpu /></el-icon>
        <span>智能助手 ({{ providerName }})</span>
      </div>
      <div class="ai-chat-header-actions">
        <el-button link @click="showConfig = true">
          <el-icon><Setting /></el-icon>
        </el-button>
        <el-button link @click="clearChat">
          <el-icon><Delete /></el-icon>
        </el-button>
        <el-button link @click="$emit('close')">
          <el-icon><Close /></el-icon>
        </el-button>
      </div>
    </div>

    <AIChatMessages
      v-model:message-list-ref="messageListRef"
      :messages="messages"
      @suggest="sendSuggestion"
    />

    <div class="ai-chat-input-area">
      <el-input
        v-model="inputContent"
        type="textarea"
        :rows="3"
        placeholder="输入您的问题 (Ctrl+Enter 发送)..."
        @keydown.ctrl.enter="sendMessage"
      />
      <div class="ai-chat-input-actions">
        <el-button type="primary" size="small" :loading="sending" @click="sendMessage">
          发送
        </el-button>
      </div>
    </div>

    <AIChatConfigDialog
      v-model:visible="showConfig"
      v-model:config="config"
      @save="saveConfig"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Close, Cpu, Delete, Setting } from '@element-plus/icons-vue'
import AIChatConfigDialog from './ai-chat/components/AIChatConfigDialog.vue'
import AIChatMessages from './ai-chat/components/AIChatMessages.vue'
import { useAIChatConfig } from './ai-chat/composables/useAIChatConfig'
import { useAIChatMessages } from './ai-chat/composables/useAIChatMessages'

defineEmits<{
  close: []
}>()

const messageListRef = ref<HTMLElement | null>(null)

const {
  showConfig,
  config,
  providerName,
  loadConfig,
  saveConfig,
} = useAIChatConfig()

const {
  messages,
  inputContent,
  sending,
  sendSuggestion,
  sendMessage,
  clearChat,
} = useAIChatMessages(messageListRef)

onMounted(() => {
  void loadConfig()
})
</script>
