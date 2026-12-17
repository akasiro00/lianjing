<template>
  <div class="workbench-sidebar">
    <div class="sidebar-container">
      <div
        v-for="item in items"
        :key="item.name"
        class="sidebar-item"
        :class="{ active: isActive(item.name) }"
      >
        <div class="sidebar-header" @click="toggleItem(item.name)">
          <div class="header-content">
            <el-icon class="arrow-icon" :class="{ 'is-active': isActive(item.name) }">
              <CaretRight />
            </el-icon>
            <span class="header-title">{{ item.title }}</span>

            <slot name="badge" :item="item">
              <el-tag
                v-if="item.count !== undefined"
                size="small"
                effect="plain"
                type="info"
                round
                class="header-badge"
              >
                {{ item.count }}
              </el-tag>
            </slot>
          </div>
        </div>

        <div v-if="$slots['header-' + item.name]" class="header-actions-wrapper">
          <slot :name="'header-' + item.name" :item="item"></slot>
        </div>

        <div v-if="isActive(item.name)" class="sidebar-body">
          <div class="sidebar-content">
            <slot :name="item.name" :item="item"></slot>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ElIcon, ElTag } from 'element-plus'
import { CaretRight } from '@element-plus/icons-vue'

const props = defineProps({
  modelValue: {
    type: [String, Number, Array],
    default: ''
  },
  accordion: {
    type: Boolean,
    default: true
  },
  items: {
    type: Array,
    default: () => []
  }
})

const emit = defineEmits(['update:modelValue'])

const isActive = (name) => {
  if (Array.isArray(props.modelValue)) {
    return props.modelValue.includes(name)
  }
  return props.modelValue === name
}

const toggleItem = (name) => {
  if (props.accordion) {
    emit('update:modelValue', props.modelValue === name ? '' : name)
    return
  }

  let newVal = Array.isArray(props.modelValue) ? [...props.modelValue] : []
  if (newVal.includes(name)) {
    newVal = newVal.filter(value => value !== name)
  } else {
    newVal.push(name)
  }
  emit('update:modelValue', newVal)
}
</script>
