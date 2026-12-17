const escapeHtml = (value: string) => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

export const renderChatMarkdown = (text: string) => {
  if (!text) return ''

  const codeBlocks: string[] = []
  const placeholderText = text.replace(/```([\s\S]*?)```/g, (_match, code) => {
    const index = codeBlocks.push(`<pre><code>${escapeHtml(code)}</code></pre>`) - 1
    return `@@CODE_BLOCK_${index}@@`
  })

  let html = escapeHtml(placeholderText)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>')

  codeBlocks.forEach((block, index) => {
    html = html.replace(`@@CODE_BLOCK_${index}@@`, block)
  })

  return html
}
