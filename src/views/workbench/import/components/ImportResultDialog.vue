<template>
  <el-dialog
    :model-value="visible"
    title="导入结果"
    width="400px"
    :close-on-click-modal="false"
    :show-close="false"
  >
    <div class="import-result-content">
      <el-icon v-if="summary.type === 'success'" :size="40" color="#67C23A">
        <CircleCheckFilled />
      </el-icon>
      <el-icon v-else :size="40" color="#E6A23C">
        <WarningFilled />
      </el-icon>

      <h3 class="import-result-title">{{ summaryTitle }}</h3>
      <p v-if="summaryDescription" class="import-result-description">{{ summaryDescription }}</p>

      <div v-if="summary.details" class="import-result-details">
        {{ summary.details }}
      </div>
    </div>
    <template #footer>
      <span class="import-result-footer">
        <el-button v-if="hasDuplicates" type="warning" plain @click="$emit('show-duplicates')">
          查看重复数据
        </el-button>
        <el-button
          v-if="hasImportedData"
          type="success"
          plain
          :loading="rebuildingIndex"
          @click="$emit('rebuild-index')"
        >
          <el-icon><Search /></el-icon>
          重建索引
        </el-button>
        <el-button type="primary" @click="$emit('close')">确定</el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { CircleCheckFilled, Search, WarningFilled } from '@element-plus/icons-vue'

const props = defineProps<{
  visible: boolean
  summary: { type: string; message: string; details: string }
  hasDuplicates: boolean
  hasImportedData: boolean
  rebuildingIndex: boolean
}>()

defineEmits(['close', 'show-duplicates', 'rebuild-index'])

const summaryParts = computed(() => props.summary.message.split('，'))
const summaryTitle = computed(() => summaryParts.value[0] || props.summary.message)
const summaryDescription = computed(() => summaryParts.value.slice(1).join('，'))
</script>
