import type { Component } from 'vue'
import {
  Coin as Database,
  Connection,
  Cpu,
  Document,
  Files,
  FolderOpened,
  Key,
  List,
  Refresh,
  Setting,
  Star,
  Tools,
  Upload,
  User
} from '@element-plus/icons-vue'

export type WorkbenchNavAction = 'rebuildIndex'

export interface WorkbenchNavItem {
  index: string
  label: string
  icon: Component
  tabId?: string
  action?: WorkbenchNavAction
}

export interface WorkbenchNavGroup {
  index: string
  label: string
  icon: Component
  items: WorkbenchNavItem[]
}

export const workbenchNavGroups: WorkbenchNavGroup[] = [
  {
    index: 'data',
    label: '数据管理',
    icon: Database,
    items: [
      { index: 'data-import', label: '数据导入', icon: Upload, tabId: 'import' },
      { index: 'data-warehouse', label: '数据中心', icon: Files, tabId: 'data-view' },
      { index: 'data-favorites', label: '数据收藏', icon: Star, tabId: 'data-favorites' },
      { index: 'template', label: '模版管理', icon: List, tabId: 'template' },
      { index: 'rebuild-index', label: '重建索引', icon: Refresh, action: 'rebuildIndex' }
    ]
  },
  {
    index: 'analysis',
    label: '智能分析',
    icon: Cpu,
    items: [
      { index: 'algo-analysis', label: '智能分析中心', icon: Cpu, tabId: 'analysis' },
      { index: 'profile-view', label: '人物档案', icon: User, tabId: 'profile-view' },
      { index: 'profile', label: '情报研判', icon: Cpu, tabId: 'profile' }
    ]
  },
  {
    index: 'settings',
    label: '系统设置',
    icon: Setting,
    items: [
      { index: 'settings-storage', label: '存储路径', icon: FolderOpened, tabId: 'settings-storage' },
      { index: 'settings-logs', label: '系统日志', icon: Document, tabId: 'settings-logs' },
      { index: 'settings-schema', label: '数据类型', icon: Connection, tabId: 'settings-schema' },
      { index: 'settings-field', label: '字典映射', icon: List, tabId: 'settings-field' },
      { index: 'settings-passwords', label: '密码管理', icon: Key, tabId: 'settings-passwords' },
      { index: 'settings-config', label: '配置管理', icon: Tools, tabId: 'settings-config' }
    ]
  }
]
