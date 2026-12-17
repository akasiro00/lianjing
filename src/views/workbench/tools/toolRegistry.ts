export type ToolKey = 'timestamp' | 'hash' | 'base64'

export interface ToolNavItem {
  type: ToolKey
  label: string
  icon: string
  description: string
}

export const TOOL_ITEMS: ToolNavItem[] = [
  {
    type: 'timestamp',
    label: '时间戳转换',
    icon: '⏱',
    description: 'Unix 时间戳与日期时间相互转换'
  },
  {
    type: 'hash',
    label: 'Hash 计算',
    icon: '#',
    description: '计算文本的 MD5、SHA1、SHA256 哈希值'
  },
  {
    type: 'base64',
    label: 'Base64 编解码',
    icon: 'B64',
    description: 'Base64 编码与解码工具'
  }
]

export function getToolMeta(type: string) {
  return TOOL_ITEMS.find(item => item.type === type) || TOOL_ITEMS[0]
}
