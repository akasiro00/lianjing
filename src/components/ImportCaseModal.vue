<template>
  <BaseModal title="导入案件" icon="📥" :show="show" @close="$emit('update:show', false)">
    <form class="case-form" @submit.prevent="handleSubmit">
      <CaseFormSection title="文件选择">
        <div class="case-form-group">
          <label>案件文件</label>
          <div class="case-file-input-wrapper">
            <div class="case-input-wrapper case-flex-1">
              <span class="case-input-icon">📂</span>
              <input type="text" v-model="form.filePath" placeholder="请选择案件文件(.case)" readonly class="case-input-readonly">
            </div>
            <button type="button" class="case-btn-secondary" @click="selectFile">浏览</button>
          </div>
        </div>
      </CaseFormSection>

      <CaseFormSection title="安全与选项">
        <div class="case-form-group">
          <label class="case-checkbox-label">
            <input type="checkbox" v-model="form.ignoreIntegrity">
            <span>
              🛡️ 忽略文件完整性检查
              <span class="case-hint-text">(仅在文件损坏时使用)</span>
            </span>
          </label>
        </div>

        <div class="case-form-group">
          <label>解密密码</label>
          <div class="case-input-wrapper">
            <span class="case-input-icon">🔑</span>
            <input type="password" v-model="form.password" placeholder="如果案件包已加密，请输入解密密码">
          </div>
        </div>
      </CaseFormSection>

      <CaseModalActions
        :loading="loading"
        :disabled="!form.filePath"
        submit-label="开始导入"
        loading-label="导入中..."
        @cancel="$emit('update:show', false)"
      />
    </form>
  </BaseModal>
</template>
<script setup>
import { ref } from 'vue'
import BaseModal from './BaseModal.vue'
import CaseFormSection from './case/CaseFormSection.vue'
import CaseModalActions from './case/CaseModalActions.vue'
import { logger } from '@/utils/logger'
import { ElMessage } from 'element-plus'

defineProps({
  show: Boolean
})

const emit = defineEmits(['update:show', 'close', 'success'])
const loading = ref(false)

const form = ref({
  filePath: '',
  ignoreIntegrity: false,
  password: ''
})

const selectFile = async () => {
  if (window.electronAPI) {
    const result = await window.electronAPI.file.selectImportFile({
      filters: [{ name: '案件文件', extensions: ['case'] }]
    })
    if (result && !result.canceled && result.filePaths.length > 0) {
      form.value.filePath = result.filePaths[0]
    }
  }
}

const handleSubmit = async () => {
  if (!form.value.filePath) return
  
  loading.value = true
  try {
    const result = await window.electronAPI.case.importCase(
      form.value.filePath,
      {
        password: form.value.password,
        ignoreIntegrity: form.value.ignoreIntegrity
      }
    )
    
    if (result.success) {
      emit('success')
      emit('update:show', false)
    } else {
      throw new Error(result.message)
    }
  } catch (error) {
    logger.error(error)
    ElMessage.error('导入失败: ' + error.message)
  } finally {
    loading.value = false
  }
}
</script>
