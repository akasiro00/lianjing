<template>
  <el-button v-if="showFavorite" type="warning" plain :disabled="selectedCount === 0" @click="$emit('favorite-selected')">
    <el-icon><Star /></el-icon>
    收藏
  </el-button>
  <el-button type="danger" :disabled="selectedCount === 0" @click="$emit('delete-selected')">
    <el-icon><Remove /></el-icon>
    批量删除
  </el-button>
  <el-button type="warning" plain @click="$emit('clear-current')">
    <el-icon><Delete /></el-icon>
    清空当前
  </el-button>
  <el-button type="danger" plain @click="$emit('clear-all')">
    <el-icon><Delete /></el-icon>
    清空全部!
  </el-button>
</template>

<script setup lang="ts">
import { Delete, Remove, Star } from '@element-plus/icons-vue'

defineProps<{
  selectedCount: number
  showFavorite?: boolean
}>()

defineEmits<{
  'favorite-selected': []
  'delete-selected': []
  'clear-current': []
  'clear-all': []
}>()
</script>
