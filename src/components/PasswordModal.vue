<template>
  <BaseModal
    title="设置密码"
    icon="🔐"
    :show="show"
    headerColor="linear-gradient(135deg, #f6d365 0%, #fda085 100%)"
    @close="$emit('update:show', false)"
  >
    <form class="password-modal-form" @submit.prevent="handleSubmit">
      <div class="password-modal-section">
        <div v-if="mode !== 'set'" class="password-modal-field">
          <label class="password-modal-label">当前密码</label>
          <div class="password-modal-input-wrapper">
            <span class="password-modal-input-icon">🔒</span>
            <input
              v-model="form.currentPassword"
              class="password-modal-input"
              type="password"
              placeholder="请输入当前密码"
              required
            >
          </div>
        </div>

        <div class="password-modal-field">
          <label class="password-modal-label">新密码</label>
          <div class="password-modal-input-wrapper">
            <span class="password-modal-input-icon">🔑</span>
            <input
              v-model="form.newPassword"
              class="password-modal-input"
              type="password"
              :placeholder="mode === 'remove' ? '留空以清除密码' : '请输入新密码'"
            >
          </div>
        </div>

        <div class="password-modal-field">
          <label class="password-modal-label">确认密码</label>
          <div class="password-modal-input-wrapper">
            <span class="password-modal-input-icon">✓</span>
            <input
              v-model="form.confirmPassword"
              class="password-modal-input"
              type="password"
              placeholder="请再次输入新密码"
            >
          </div>
        </div>
      </div>

      <div v-if="mode === 'remove' || (mode === 'update' && !form.newPassword)" class="password-modal-hint">
        <span class="password-modal-hint-icon">提示</span>
        <span>留空新密码以清除密码（取消加密）</span>
      </div>

      <div class="password-modal-actions">
        <button
          type="button"
          class="password-modal-button password-modal-button-cancel"
          @click="$emit('update:show', false)"
        >
          取消
        </button>
        <button
          type="submit"
          class="password-modal-button password-modal-button-save"
          :disabled="loading"
        >
          {{ loading ? '处理中...' : '确认设置' }}
        </button>
      </div>
    </form>
  </BaseModal>
</template>

<script setup>
import { ref } from 'vue'
import { ElMessage } from 'element-plus'

import BaseModal from './BaseModal.vue'
import { logger } from '@/utils/logger'

const props = defineProps({
  caseId: {
    type: Number,
    required: true
  },
  show: Boolean,
  mode: {
    type: String,
    default: 'set',
    validator: (value) => ['set', 'update', 'remove'].includes(value)
  }
})

const emit = defineEmits(['update:show', 'close', 'success'])
const loading = ref(false)

const form = ref({
  currentPassword: '',
  newPassword: '',
  confirmPassword: ''
})

const handleSubmit = async () => {
  if (form.value.newPassword !== form.value.confirmPassword) {
    ElMessage.warning('两次输入的密码不一致')
    return
  }

  loading.value = true
  try {
    const updateData = {
      id: props.caseId,
      password: form.value.newPassword,
      currentPassword: form.value.currentPassword
    }

    if (window.electronAPI) {
      await window.electronAPI.case.update(updateData)
      emit('success')
      emit('update:show', false)
    }
  } catch (error) {
    logger.error(error)
    ElMessage.error('操作失败: ' + error.message)
  } finally {
    loading.value = false
  }
}
</script>
