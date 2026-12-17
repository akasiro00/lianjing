<template>
  <el-alert
    title="配置数据类型的图标 (Emoji 或 Unicode)"
    type="info"
    :closable="false"
    class="field-mapping-alert"
    show-icon
  />

  <div class="field-icon-grid">
    <el-card
      v-for="key in iconKeys"
      :key="key"
      shadow="hover"
      class="field-icon-card"
    >
      <template #header>
        <div class="field-icon-card-header">
          <div class="field-icon-key">
            <span class="field-icon-key-text" :title="key">{{ key }}</span>
            <el-icon v-if="isSystemIcon(key)" title="系统内置" class="field-icon-lock"><Lock /></el-icon>
          </div>
          <el-button
            link
            type="danger"
            :icon="Delete"
            :disabled="isSystemIcon(key)"
            :title="isSystemIcon(key) ? '系统内置图标类型不可删除' : '删除'"
            @click="$emit('remove-icon', key)"
          />
        </div>
      </template>
      <div class="field-icon-editor">
        <span class="field-icon-preview">{{ iconMap[key] || '❓' }}</span>
        <el-input
          :model-value="iconMap[key]"
          placeholder="图标"
          @update:model-value="$emit('update-icon', key, String($event))"
        >
          <template #prepend>图标</template>
        </el-input>
      </div>
    </el-card>

    <button type="button" class="field-icon-add-card" @click="$emit('add-icon')">
      <el-icon :size="32" class="field-icon-add-icon"><Plus /></el-icon>
      <span>添加图标映射</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Delete, Lock, Plus } from '@element-plus/icons-vue'

const props = defineProps<{
  iconMap: Record<string, string>
  isSystemIcon: (key: string) => boolean
}>()

defineEmits<{
  'update-icon': [key: string, value: string]
  'add-icon': []
  'remove-icon': [key: string]
}>()

const iconKeys = computed(() => Object.keys(props.iconMap))
</script>
