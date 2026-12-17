<template>
  <el-dialog
    :model-value="visible"
    title="AI 设置"
    width="400px"
    append-to-body
    @update:model-value="$emit('update:visible', $event)"
  >
    <el-form label-width="100px">
      <el-form-item label="服务商">
        <el-radio-group v-model="configModel.provider">
          <el-radio label="qwen">通义千问 (Qwen)</el-radio>
          <el-radio label="deepseek">DeepSeek</el-radio>
          <el-radio label="custom">自定义 (Local/Ollama)</el-radio>
        </el-radio-group>
      </el-form-item>

      <template v-if="configModel.provider === 'deepseek' || configModel.provider === 'qwen'">
        <el-form-item label="API Key">
          <el-input v-model="configModel.apiKey" type="password" show-password placeholder="sk-..." />
          <div class="ai-chat-form-tip">
            {{ configModel.provider === 'qwen' ? '请前往阿里云DashScope获取' : '请前往DeepSeek官网获取' }}
          </div>
        </el-form-item>
      </template>

      <template v-else>
        <el-form-item label="Base URL">
          <el-input v-model="configModel.baseUrl" placeholder="http://localhost:11434/v1" />
        </el-form-item>
        <el-form-item label="Model Name">
          <el-input v-model="configModel.model" placeholder="deepseek-r1:7b" />
        </el-form-item>
        <el-form-item label="API Key">
          <el-input v-model="configModel.apiKey" placeholder="可选" />
        </el-form-item>
      </template>

      <el-form-item label="温度">
        <el-slider v-model="configModel.temperature" :min="0" :max="1" :step="0.1" />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="$emit('update:visible', false)">取消</el-button>
      <el-button type="primary" @click="$emit('save')">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AIChatConfig } from '../composables/useAIChatConfig'

const props = defineProps<{
  visible: boolean
  config: AIChatConfig
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  'update:config': [value: AIChatConfig]
  save: []
}>()

const configModel = computed({
  get: () => props.config,
  set: value => emit('update:config', value),
})
</script>
