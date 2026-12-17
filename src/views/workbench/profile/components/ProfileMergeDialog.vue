<template>
  <el-dialog
    :model-value="visible"
    @update:model-value="$emit('update:visible', $event)"
    title="合并档案"
    width="500px"
  >
    <div class="merge-confirm-content">
      <p>您选择了 <strong>{{ selectedProfiles.length }}</strong> 个档案进行合并。</p>
      <p>请选择保留哪一个作为<strong>主档案</strong>（其他档案的数据将迁移至主档案，原来的档案将被删除）：</p>
      
      <el-radio-group v-model="localTargetId" class="merge-target-list">
        <el-radio 
          v-for="profile in selectedProfiles" 
          :key="profile.id" 
          :label="profile.id"
          border
          class="merge-target-option"
        >
          {{ profile.name }} ({{ profile.id_card || '无身份证' }})
        </el-radio>
      </el-radio-group>
    </div>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="$emit('update:visible', false)">取消</el-button>
        <el-button type="primary" @click="handleConfirm" :loading="loading">
          确认合并
        </el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  visible: boolean;
  selectedProfiles: any[];
  loading: boolean;
}>()

const emit = defineEmits(['update:visible', 'confirm'])

const localTargetId = ref<number | undefined>(undefined)

watch(() => props.visible, (val) => {
    if (val && props.selectedProfiles.length > 0) {
        localTargetId.value = props.selectedProfiles[0].id
    }
})

const handleConfirm = () => {
    if (localTargetId.value) {
        emit('confirm', localTargetId.value)
    }
}
</script>
