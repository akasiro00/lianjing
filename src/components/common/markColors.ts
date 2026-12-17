export interface MarkColorOption {
  value: string
  label: string
  title: string
  bg: string
  border: string
}

export const markColors: MarkColorOption[] = [
  { value: 'red', label: '严重', title: '严重 (红)', bg: '#fef0f0', border: '#f56c6c' },
  { value: 'yellow', label: '可疑', title: '可疑 (橙)', bg: '#fdf6ec', border: '#e6a23c' },
  { value: 'green', label: '正常', title: '正常 (绿)', bg: '#f0f9eb', border: '#67c23a' },
  { value: 'blue', label: '关注', title: '关注 (蓝)', bg: '#ecf5ff', border: '#409eff' },
  { value: 'gray', label: '搁置', title: '搁置 (灰)', bg: '#f4f4f5', border: '#909399' },
]
