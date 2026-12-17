<template>
  <el-dialog
    :model-value="visible"
    title="详细记录列表"
    width="600px"
    append-to-body
    @update:model-value="$emit('update:visible', $event)"
  >
    <el-table :data="records" border stripe height="400">
      <el-table-column type="index" label="#" width="60" />
      <el-table-column label="记录内容" prop="content">
        <template #default="{ row }">
          {{ row.content }}
        </template>
      </el-table-column>
    </el-table>
  </el-dialog>
</template>

<script setup>
defineProps({
  visible: {
    type: Boolean,
    required: true
  },
  records: {
    type: Array,
    default: () => []
  }
})

defineEmits(['update:visible'])
</script>
