<template>
  <BaseModal title="新增案件" icon="📋" :show="show" @close="$emit('update:show', false)">
    <form class="case-form" @submit.prevent="handleSubmit">
      <CaseFormSection title="基本信息">
        <div class="case-form-group">
          <label>案件编号 <span class="case-tag-auto">自动生成</span></label>
          <div class="case-input-wrapper">
            <span class="case-input-icon">🔢</span>
            <input type="text" :value="form.caseNumber" readonly class="case-input-readonly">
          </div>
        </div>

        <div class="case-form-group">
          <label>案件名称 <span class="case-required">*</span></label>
          <div class="case-input-wrapper">
            <span class="case-input-icon">📝</span>
            <input type="text" v-model="form.caseName" required placeholder="请输入案件名称">
          </div>
        </div>

        <div class="case-form-group">
          <label>案件类别 <span class="case-required">*</span></label>
          <div class="case-input-wrapper">
            <span class="case-input-icon">📂</span>
            <select v-model="form.caseCategory" required>
              <option value="">请选择案件类别</option>
              <option value="初核">初核</option>
              <option value="留置">留置</option>
            </select>
          </div>
        </div>

        <div class="case-form-group">
          <label>立案时间 <span class="case-required">*</span></label>
          <div class="case-input-wrapper">
            <span class="case-input-icon">📅</span>
            <input type="date" v-model="form.createTime" required>
          </div>
        </div>
      </CaseFormSection>

      <CaseFormSection title="安全设置">
        <div class="case-form-group">
          <label>案件加密 <span class="case-tag-optional">可选</span></label>
          <div class="case-input-wrapper">
            <span class="case-input-icon">🔑</span>
            <input type="password" v-model="form.casePassword" placeholder="设置访问密码（可选）">
          </div>
          <p class="case-help-text">💡 设置后需要密码才能打开案件</p>
        </div>
      </CaseFormSection>

      <CaseFormSection title="案情简介">
        <div class="case-form-group">
          <label>详细描述 <span class="case-tag-optional">可选</span></label>
          <textarea v-model="form.caseDescription" rows="6" placeholder="请输入案情简介..." maxlength="1000"></textarea>
          <div class="case-char-count">{{ form.caseDescription.length }}/1000</div>
        </div>
      </CaseFormSection>

      <CaseModalActions
        :loading="loading"
        submit-label="保存案件"
        loading-label="保存中..."
        @cancel="$emit('update:show', false)"
      />
    </form>
  </BaseModal>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import BaseModal from './BaseModal.vue'
import CaseFormSection from './case/CaseFormSection.vue'
import CaseModalActions from './case/CaseModalActions.vue'
import { ElMessage } from 'element-plus'
import {
  createNewCaseForm,
  toCreateCasePayload
} from './case/caseFormModel'
import { useCaseStore } from '../stores/case'
import { logger } from '@/utils/logger'

defineProps({
  show: Boolean
})

const emit = defineEmits(['update:show', 'close', 'success'])
const caseStore = useCaseStore()
const loading = ref(false)
const form = ref(createNewCaseForm())

const handleSubmit = async () => {
  loading.value = true
  try {
    await caseStore.createCase(toCreateCasePayload(form.value))
    emit('success')
    emit('update:show', false)
  } catch (error: any) {
    logger.error(error)
    ElMessage.error('创建失败: ' + (error?.message || '未知错误'))
  } finally {
    loading.value = false
  }
}
</script>
