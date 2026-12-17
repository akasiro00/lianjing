<template>
  <div
    v-if="visible"
    ref="menuRef"
    class="table-context-menu"
    :style="{ top: `${menuPosition.y}px`, left: `${menuPosition.x}px` }"
    @click.stop
    @contextmenu.prevent
  >
    <template v-if="enableMarking">
      <div class="menu-title">标记</div>
      <div class="colors-grid">
        <button
          v-for="color in colors"
          :key="color.value"
          type="button"
          class="color-item"
          :class="{ active: currentColor === color.value }"
          :style="{ backgroundColor: color.bg, borderColor: color.border }"
          :title="color.label"
          @click="selectMark(color.value)"
        >
          <span v-if="currentColor === color.value">✓</span>
        </button>
      </div>
      <button type="button" class="menu-item" @click="runCommand('clear-mark')">取消标记</button>
      <div class="menu-divider"></div>
    </template>

    <button type="button" class="menu-item" :disabled="!hasCell" @click="runCommand('copy-cell')">
      复制单元格文本
    </button>
    <button type="button" class="menu-item" @click="runCommand('copy-rows-excel')">
      复制选中行到 EXCEL
    </button>

    <template v-if="showBankActions">
      <div class="menu-divider"></div>
      <button type="button" class="menu-item" @click="runCommand('address-query')">关联地址查询</button>
      <button type="button" class="menu-item" @click="runCommand('locate-own-transaction')">
        定位本方账户中的该条流水
      </button>
      <button type="button" class="menu-item" @click="runCommand('locate-counterparty-transaction')">
        定位对方账户中的该条流水
      </button>
      <button type="button" class="menu-item" @click="runCommand('suspected-related-transactions')">
        疑似关联流水
      </button>
    </template>

    <div class="menu-divider"></div>
    <button type="button" class="menu-item" @click="runCommand('copy-rows')">复制选中行</button>
    <button type="button" class="menu-item" @click="runCommand('open-selected-rows')">
      在新窗口打开选中行
    </button>
    <button type="button" class="menu-item" @click="runCommand('show-source-file')">
      查看所属文件信息
    </button>

    <slot name="custom"></slot>
  </div>
  <div v-if="visible" class="menu-mask" @click="emit('close')" @contextmenu.prevent="emit('close')"></div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { markColors } from './markColors'
import { useFloatingPosition } from './useFloatingPosition'

const props = defineProps({
  visible: Boolean,
  x: {
    type: Number,
    default: 0
  },
  y: {
    type: Number,
    default: 0
  },
  currentColor: {
    type: String,
    default: ''
  },
  enableMarking: {
    type: Boolean,
    default: true
  },
  showBankActions: {
    type: Boolean,
    default: false
  },
  hasCell: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['mark', 'command', 'close'])
const menuRef = ref<HTMLElement | null>(null)
const colors = markColors

const { position: menuPosition } = useFloatingPosition(menuRef, {
  visible: () => props.visible,
  x: () => props.x,
  y: () => props.y,
  watchSources: () => [
    props.enableMarking,
    props.showBankActions,
    props.hasCell
  ],
})

const selectMark = (color: string) => {
  emit('mark', color)
  emit('close')
}

const runCommand = (command: string) => {
  emit('command', command)
}
</script>
