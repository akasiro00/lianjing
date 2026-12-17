import { nextTick, ref, type Ref } from 'vue'

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  loading?: boolean
}

export function useAIChatMessages(messageListRef: Ref<HTMLElement | null>) {
  const messages = ref<ChatMessage[]>([])
  const inputContent = ref('')
  const sending = ref(false)

  const scrollToBottom = () => {
    void nextTick(() => {
      const element = messageListRef.value
      if (element) {
        element.scrollTop = element.scrollHeight
      }
    })
  }

  const sendSuggestion = (text: string) => {
    inputContent.value = text
    void sendMessage()
  }

  const sendMessage = async () => {
    if (!inputContent.value.trim() || sending.value) return

    const userMessage = inputContent.value.trim()
    messages.value.push({ role: 'user', content: userMessage })
    inputContent.value = ''
    sending.value = true
    scrollToBottom()

    const history = messages.value
      .map(message => ({
        role: message.role,
        content: message.content,
      }))
      .slice(-10)

    const aiMessageIndex = messages.value.push({ role: 'assistant', content: '', loading: true }) - 1
    let currentContent = ''

    window.electronAPI.ai.chat(
      history,
      token => {
        currentContent += token
        if (messages.value[aiMessageIndex]) {
          messages.value[aiMessageIndex].content = currentContent
          scrollToBottom()
        }
      },
      () => {
        if (messages.value[aiMessageIndex]) {
          messages.value[aiMessageIndex].loading = false
        }
        sending.value = false
      },
      error => {
        if (messages.value[aiMessageIndex]) {
          messages.value[aiMessageIndex].content += `\n[Error: ${error}]`
          messages.value[aiMessageIndex].loading = false
        }
        sending.value = false
      },
    )
  }

  const clearChat = () => {
    messages.value = []
  }

  return {
    messages,
    inputContent,
    sending,
    scrollToBottom,
    sendSuggestion,
    sendMessage,
    clearChat,
  }
}
