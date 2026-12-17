<template>
  <el-dialog
    :model-value="visible"
    title="重复数据详情"
    width="900px"
    append-to-body
    @update:model-value="$emit('update:visible', $event)"
  >
    <div class="duplicate-viewer">
      <el-alert
        title="以下数据因与现有记录完全重复（或在本次导入中重复）而被忽略，无需操作，仅供查阅。"
        type="info"
        show-icon
        :closable="false"
        class="duplicate-viewer__alert"
      />

      <el-table :data="previewRows" border stripe height="500">
        <el-table-column type="index" label="#" width="60" />
        <el-table-column
          v-for="col in columns"
          :key="col"
          :prop="col"
          :label="col"
          show-overflow-tooltip
        />
      </el-table>

      <div v-if="rows.length > previewLimit" class="duplicate-viewer__limit">
        仅显示前 {{ previewLimit }} 条重复记录（共 {{ rows.length }} 条）
      </div>
    </div>

    <template #footer>
      <div class="duplicate-viewer__footer">
        <span class="duplicate-viewer__warning">
          <el-icon><WarningFilled /></el-icon>
          注意：强制导入将忽略重复检查并在数据库中创建新记录（即使内容完全相同）。
        </span>
        <div>
          <el-button @click="$emit('update:visible', false)">关闭</el-button>
          <el-button type="warning" @click="$emit('force-import')">
            强制导入所有重复项
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { WarningFilled } from '@element-plus/icons-vue'

const props = withDefaults(defineProps<{
  visible: boolean
  rows: any[]
  columns: string[]
  previewLimit?: number
}>(), {
  previewLimit: 100,
})

defineEmits<{
  (event: 'update:visible', value: boolean): void
  (event: 'force-import'): void
}>()

const previewRows = computed(() => props.rows.slice(0, props.previewLimit))
</script>
