<template>
  <BaseModal title="编辑案件" icon="✏️" :show="show" @close="$emit('update:show', false)">
    <form class="case-form" @submit.prevent="handleSubmit">
      <CaseFormSection title="基本信息">
        <div class="case-form-group">
          <label>案件编号 <span class="case-tag-auto">只读</span></label>
          <div class="case-input-wrapper">
            <span class="case-input-icon">🔢</span>
            <input type="text" v-model="form.caseNumber" readonly class="case-input-readonly">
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

      <CaseFormSection title="案情简介">
        <div class="case-form-group">
          <label>详细描述 <span class="case-tag-optional">可选</span></label>
          <textarea v-model="form.caseDescription" rows="6" placeholder="请输入案情简介..." maxlength="1000"></textarea>
          <div class="case-char-count">{{ form.caseDescription ? form.caseDescription.length : 0 }}/1000</div>
        </div>
      </CaseFormSection>

      <CaseModalActions
        :loading="loading"
        submit-label="保存修改"
        loading-label="保存中..."
        @cancel="$emit('update:show', false)"
      />
    </form>
  </BaseModal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import BaseModal from './BaseModal.vue'
import CaseFormSection from './case/CaseFormSection.vue'
import CaseModalActions from './case/CaseModalActions.vue'
import {
  createEditCaseForm,
  toUpdateCasePayload
} from './case/caseFormModel'
import { useCaseStore } from '../stores/case'
import { logger } from '@/utils/logger'

const props = defineProps({
  show: Boolean,
  caseData: {
    type: Object,
    required: true
  }
})

const emit = defineEmits(['update:show', 'close', 'success'])
const caseStore = useCaseStore()
const loading = ref(false)
const form = ref(createEditCaseForm(props.caseData))

watch(() => props.caseData, (caseData) => {
  form.value = createEditCaseForm(caseData)
}, { immediate: true })

const handleSubmit = async () => {
  loading.value = true
  try {
    await caseStore.updateCase(toUpdateCasePayload(form.value))
    emit('success')
    emit('update:show', false)
  } catch (error) {
    logger.error('Failed to update case:', error)
  } finally {
    loading.value = false
  }
}
</script>
