<template>
  <aside class="sidebar">
    <div class="sidebar-header">
      <h3>{{ title }}</h3>
    </div>
    <nav class="sidebar-nav">
      <template v-for="item in items" :key="item.type">
        <div 
          class="sidebar-item"
          :class="{ active: currentType === item.type }"
          @click="handleClick(item.type)"
        >
          <div class="item-content">
            <span class="icon">{{ item.icon }}</span>
            <span class="label">{{ item.label }}</span>
          </div>
        </div>
        <!-- Active Content Slot -->
        <div v-show="expandedId === item.type" class="active-item-content">
           <slot name="active-content" :type="item.type"></slot>
        </div>
      </template>

    </nav>
    <div class="sidebar-footer">
      <div class="sidebar-item" @click="$router.push('/settings/field-mapping')">
         <div class="item-content">
            <span class="icon">⚙️</span>
            <span class="label">字典映射</span>
         </div>
      </div>
    </div>
  </aside>
</template>

<script setup>
/**
 * @file Sidebar.vue
 * @description 通用侧边栏组件，支持图标和选中状态
 * @author xq
 * @date 2025-01-16 13:30:00
 */

import { ref, watch } from 'vue'

const props = defineProps({
  title: {
    type: String,
    default: '分类导航'
  },
  items: {
    type: Array,
    required: true,
    // [{ type: 'bank', label: '银行流水', icon: '🏦' }]
  },
  currentType: {
    type: String,
    required: true
  }
})

const expandedId = ref(null)

watch(() => props.currentType, (newVal) => {
  if (newVal && newVal !== expandedId.value) {
    expandedId.value = newVal
  }
}, { immediate: true })

const emit = defineEmits(['select'])

const handleClick = (type) => {
  if (expandedId.value === type) {
    expandedId.value = null
  } else {
    expandedId.value = type
  }
  emit('select', type)
}
</script>

<style scoped>
.sidebar {
  width: 240px;
  height: 100%;
  background-color: var(--surface-card);
  border-right: 1px solid var(--color-border);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
}

.sidebar-header {
  padding: 15px 20px;
  border-bottom: 1px solid var(--color-border);
}

.sidebar-header h3 {
  margin: 0;
  color: var(--color-text-primary);
  font-size: 0.95rem;
}

.sidebar-nav {
  padding: 10px 0;
  flex: 1;
  overflow-y: auto;
}

.sidebar-item {
  padding: 14px 20px;
  cursor: pointer;
  color: var(--color-text-regular);
  border-left: 4px solid transparent;
  transition: all var(--transition-fast);
  border-bottom: 1px solid var(--color-border-light);
}

.sidebar-item:hover {
  color: var(--color-primary);
}

.sidebar-item.active {
  color: var(--color-primary);
  background: var(--color-primary-light);
  border-left-color: var(--color-primary);
  font-weight: 600;
}

.item-content {
  display: flex;
  align-items: center;
  gap: 10px;
}

.active-item-content {
  background: var(--surface-subtle);
  border-bottom: 1px solid var(--color-border-light);
}

.icon {
  font-size: 1.1rem;
}

.label {
  font-size: 0.9rem;
}

.sidebar-footer {
  border-top: 1px solid var(--color-border);
  flex-shrink: 0;
}
</style>
