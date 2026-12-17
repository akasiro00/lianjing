import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { logger } from '@/utils/logger'

export type AIProvider = 'qwen' | 'deepseek' | 'custom'

export interface AIChatConfig {
  provider: AIProvider
  baseUrl: string
  apiKey: string
  model: string
  temperature: number
}

const defaultConfig: AIChatConfig = {
  provider: 'qwen',
  baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  apiKey: '',
  model: 'qwen-plus',
  temperature: 0.7,
}

const inferProvider = (baseUrl: string, model: string): AIProvider => {
  if (baseUrl.includes('deepseek')) return 'deepseek'
  if (baseUrl.includes('dashscope') || model.includes('qwen')) return 'qwen'
  return 'custom'
}

export function useAIChatConfig() {
  const showConfig = ref(false)
  const config = ref<AIChatConfig>({ ...defaultConfig })

  const providerName = computed(() => {
    switch (config.value.provider) {
      case 'qwen':
        return 'Qwen'
      case 'deepseek':
        return 'DeepSeek'
      case 'custom':
        return 'Custom'
      default:
        return 'AI'
    }
  })

  const loadConfig = async () => {
    try {
      const saved = await window.electronAPI.ai.getConfig()
      if (saved.baseUrl) config.value.baseUrl = saved.baseUrl
      if (saved.apiKey) config.value.apiKey = saved.apiKey
      if (saved.model) config.value.model = saved.model
      if (saved.temperature) config.value.temperature = saved.temperature
      config.value.provider = inferProvider(config.value.baseUrl, config.value.model)
    } catch (error) {
      logger.error('Failed to load AI config', error)
    }
  }

  const saveConfig = async () => {
    try {
      await window.electronAPI.ai.saveConfig({
        baseUrl: config.value.baseUrl,
        apiKey: config.value.apiKey,
        model: config.value.model,
        temperature: config.value.temperature,
      })
      showConfig.value = false
      ElMessage.success('配置已保存')
    } catch (error: any) {
      ElMessage.error(`保存失败: ${error?.message || '未知错误'}`)
    }
  }

  watch(() => config.value.provider, value => {
    if (value === 'deepseek') {
      config.value.baseUrl = 'https://api.deepseek.com/v1'
      config.value.model = 'deepseek-chat'
      return
    }

    if (value === 'qwen') {
      config.value.baseUrl = 'https://dashscope.aliyuncs.com/compatible-mode/v1'
      config.value.model = 'qwen-plus'
      return
    }

    if (config.value.baseUrl.includes('deepseek') || config.value.baseUrl.includes('dashscope')) {
      config.value.baseUrl = 'http://localhost:11434/v1'
      config.value.model = 'deepseek-r1:7b'
    }
  })

  return {
    showConfig,
    config,
    providerName,
    loadConfig,
    saveConfig,
  }
}
