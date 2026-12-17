<template>
  <el-dialog
    v-model="visible"
    title="收藏流水"
    width="460px"
    append-to-body
    destroy-on-close
  >
    <div class="favorite-dialog-body">
      <div class="favorite-dialog-summary">
        将收藏 {{ total }} 条流水
      </div>

      <el-form label-position="top">
        <el-form-item label="批注">
          <el-input
            v-model="draftComment"
            type="textarea"
            :rows="3"
            maxlength="300"
            show-word-limit
            placeholder="例如：xxx分红流水"
          />
        </el-form-item>

        <el-alert
          v-if="duplicateCount > 0"
          type="warning"
          :closable="false"
          show-icon
          :title="`其中 ${duplicateCount} 条流水已经收藏`"
        />

        <el-form-item v-if="duplicateCount > 0" label="重复收藏处理">
          <el-radio-group v-model="draftDuplicateMode" class="favorite-duplicate-options">
            <el-radio label="overwrite">覆盖原批注</el-radio>
            <el-radio label="merge">合并批注</el-radio>
            <el-radio label="skip">跳过已收藏</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleConfirm">
        收藏
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { FavoriteDuplicateMode } from '../../../electron/common/types'

const props = defineProps<{
  modelValue: boolean
  total: number
  duplicateCount: number
  submitting?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  confirm: [payload: { comment: string; duplicateMode: FavoriteDuplicateMode }]
}>()

const draftComment = ref('')
const draftDuplicateMode = ref<FavoriteDuplicateMode>('skip')

const visible = computed({
  get: () => props.modelValue,
  set: value => emit('update:modelValue', value),
})

watch(() => props.modelValue, value => {
  if (!value) return
  draftComment.value = ''
  draftDuplicateMode.value = props.duplicateCount > 0 ? 'skip' : 'overwrite'
})

const handleConfirm = () => {
  emit('confirm', {
    comment: draftComment.value,
    duplicateMode: props.duplicateCount > 0 ? draftDuplicateMode.value : 'overwrite',
  })
}
</script>

<style scoped>
.favorite-dialog-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.favorite-dialog-summary {
  color: #475569;
  font-size: 13px;
}

.favorite-duplicate-options {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}
</style>
