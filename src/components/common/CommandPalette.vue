<template>
  <div v-if="visible" class="command-palette-overlay" @click.self="close">
    <div class="command-palette-modal">
      <div class="command-palette-search">
        <el-input
          ref="inputRef"
          v-model="query"
          placeholder="搜索命令、案件或功能 (Type '?' for help)"
          :prefix-icon="Search"
          clearable
          @input="handleInput"
          @keydown.down.prevent="navigate(1)"
          @keydown.up.prevent="navigate(-1)"
          @keydown.enter.prevent="execute"
          @keydown.esc.prevent="close"
        />
      </div>

      <CommandPaletteResults
        v-if="filteredItems.length > 0"
        :items="filteredItems"
        :active-index="activeIndex"
        @select="selectItem"
        @hover="setActiveIndex"
      />

      <div v-else-if="query" class="command-palette-empty">
        <el-empty description="未找到匹配项" :image-size="60" />
      </div>

      <div class="command-palette-footer">
        <span>
          <kbd class="command-palette-key">↑</kbd>
          <kbd class="command-palette-key">↓</kbd>
          导航
          <kbd class="command-palette-key">Enter</kbd>
          执行
          <kbd class="command-palette-key">Esc</kbd>
          关闭
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Search, House, Money, Folder, Setting } from '@element-plus/icons-vue'
import CommandPaletteResults from './CommandPaletteResults.vue'
import { useCommandPalette, type CommandItem } from './useCommandPalette'

const router = useRouter()
const openTab = inject('openTab') as (id: string, props?: any) => void
const inputRef = ref()

const baseCommands: CommandItem[] = [
  {
    title: '返回案件列表',
    subtitle: '跳转到案件选择页面',
    icon: House,
    action: () => router.push('/cases'),
    keywords: ['home', 'case', 'list']
  },
  {
    title: '资金穿透分析',
    subtitle: '跳转到资金分析工作台',
    icon: Money,
    action: () => openTab('money-flow'),
    keywords: ['money', 'flow', 'analysis']
  },
  {
    title: '数据导入',
    subtitle: '导入银行流水/话单等数据',
    icon: Folder,
    action: () => openTab('import'),
    keywords: ['data', 'import', 'upload']
  },
  {
    title: '数据中心',
    subtitle: '查看已导入的数据表',
    icon: Folder,
    action: () => openTab('data-view'),
    keywords: ['data', 'warehouse', 'table']
  },
  {
    title: '系统设置',
    subtitle: '配置系统参数',
    icon: Setting,
    action: () => openTab('settings-config'),
    keywords: ['settings', 'config']
  },
  {
    title: '文档密码管理',
    subtitle: '管理加密银行流水自动解密预设密码',
    icon: Setting,
    action: () => openTab('settings-passwords'),
    keywords: ['password', 'decrypt', '密码', '解密']
  }
]

const dynamicResults = ref<CommandItem[]>([])
const allItems = computed(() => [...baseCommands, ...dynamicResults.value])

const {
  visible,
  query,
  activeIndex,
  filteredItems,
  open,
  close,
  toggle,
  navigate,
  execute,
  selectItem,
  setActiveIndex,
  handleInput
} = useCommandPalette({
  items: allItems,
  inputRef
})

const handleKeydown = (event: KeyboardEvent) => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
    event.preventDefault()
    toggle()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})

defineExpose({ open, close, toggle })
</script>
