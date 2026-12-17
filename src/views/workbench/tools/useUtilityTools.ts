import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import CryptoJS from 'crypto-js'
import { getToolMeta, TOOL_ITEMS, type ToolKey } from './toolRegistry'

export function formatToolDate(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  const second = String(date.getSeconds()).padStart(2, '0')
  return `${year}-${month}-${day} ${hour}:${minute}:${second}`
}

export function useUtilityTools() {
  const activeTool = ref<ToolKey>('timestamp')
  const currentTool = computed(() => getToolMeta(activeTool.value))

  const tsInput = ref(String(Math.floor(Date.now() / 1000)))
  const tsResult = ref('')
  const dateInput = ref(formatToolDate(new Date()))
  const dateResult = ref('')

  const hashInput = ref('')
  const md5Result = computed(() => hashInput.value ? CryptoJS.MD5(hashInput.value).toString() : '')
  const sha1Result = computed(() => hashInput.value ? CryptoJS.SHA1(hashInput.value).toString() : '')
  const sha256Result = computed(() => hashInput.value ? CryptoJS.SHA256(hashInput.value).toString() : '')

  const base64Text = ref('')
  const base64Code = ref('')

  const setCurrentTimestamp = () => {
    tsInput.value = String(Math.floor(Date.now() / 1000))
  }

  const setCurrentDate = () => {
    dateInput.value = formatToolDate(new Date())
  }

  const convertTs = () => {
    const timestamp = Number.parseInt(String(tsInput.value), 10)
    if (Number.isNaN(timestamp)) {
      tsResult.value = '无效的时间戳'
      return
    }

    const date = new Date(String(timestamp).length > 10 ? timestamp : timestamp * 1000)
    tsResult.value = Number.isNaN(date.getTime()) ? '无效的时间戳' : formatToolDate(date)
  }

  const convertDate = () => {
    const date = new Date(dateInput.value)
    if (Number.isNaN(date.getTime())) {
      dateResult.value = '无效的日期格式'
      return
    }
    dateResult.value = Math.floor(date.getTime() / 1000).toString()
  }

  const toBase64 = () => {
    try {
      const words = CryptoJS.enc.Utf8.parse(base64Text.value)
      base64Code.value = CryptoJS.enc.Base64.stringify(words)
    } catch {
      ElMessage.error('编码失败')
    }
  }

  const fromBase64 = () => {
    try {
      const words = CryptoJS.enc.Base64.parse(base64Code.value)
      base64Text.value = CryptoJS.enc.Utf8.stringify(words)
    } catch {
      ElMessage.error('解码失败：无效的 Base64 字符串')
    }
  }

  const copyText = (text: string) => {
    if (!text) return
    void navigator.clipboard.writeText(text)
  }

  return {
    activeTool,
    currentTool,
    sidebarItems: TOOL_ITEMS,
    tsInput,
    tsResult,
    dateInput,
    dateResult,
    hashInput,
    md5Result,
    sha1Result,
    sha256Result,
    base64Text,
    base64Code,
    setCurrentTimestamp,
    setCurrentDate,
    convertTs,
    convertDate,
    toBase64,
    fromBase64,
    copyText
  }
}
