<template>
  <BaseModal title="导出案件" icon="📤" :show="show" @close="$emit('update:show', false)">
    <form class="case-form case-form--info" @submit.prevent="handleSubmit">
      <CaseFormSection title="导出设置">
        <div class="case-form-group">
          <label>导出路径</label>
          <div class="case-file-input-wrapper">
            <div class="case-input-wrapper case-flex-1">
              <span class="case-input-icon">📂</span>
              <input type="text" v-model="form.exportPath" placeholder="请选择导出路径" readonly class="case-input-readonly">
            </div>
            <button type="button" class="case-btn-secondary" @click="selectPath">浏览</button>
          </div>
        </div>

        <div class="case-form-group">
          <label>导出人</label>
          <div class="case-input-wrapper">
            <span class="case-input-icon">👤</span>
            <input type="text" v-model="form.exporterName" placeholder="请输入导出人姓名">
          </div>
        </div>
      </CaseFormSection>

      <CaseFormSection title="安全选项">
        <div class="case-form-group">
          <label class="case-checkbox-label">
            <input type="checkbox" v-model="form.encryptPackage">
            <span>加密整个案件包</span>
          </label>
        </div>

        <div class="case-form-group" v-if="form.encryptPackage">
          <label>包加密密码</label>
          <div class="case-input-wrapper">
            <span class="case-input-icon">🔑</span>
            <input type="password" v-model="form.packagePassword" placeholder="请输入加密密码">
          </div>
        </div>
      </CaseFormSection>

      <CaseModalActions
        :loading="loading"
        :disabled="!form.exportPath"
        submit-label="开始导出"
        loading-label="导出中..."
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
import { ElMessage } from 'element-plus'

const props = defineProps({
  show: Boolean,
  caseId: {
    type: Number,
    required: true
  }
})

const emit = defineEmits(['update:show', 'close', 'success'])
const loading = ref(false)

const form = ref({
  exportPath: '',
  exporterName: '',
  encryptPackage: false,
  packagePassword: ''
})

const selectPath = async () => {
  if (window.electronAPI) {
    const path = await window.electronAPI.file.selectExportPath()
    if (path) {
      form.value.exportPath = path
    }
  }
}

const handleSubmit = async () => {
  if (!form.value.exportPath) return
  
  loading.value = true
  try {
    const result = await window.electronAPI.case.export(props.caseId, {
      exportPath: form.value.exportPath,
      exporterName: form.value.exporterName,
      encryptPackage: form.value.encryptPackage,
      packagePassword: form.value.packagePassword
    })

    if (result.success) {
      ElMessage.success(`导出成功: ${result.filePath}`)
      emit('success', result.filePath)
      emit('update:show', false)
    } else {
      ElMessage.error('导出失败')
    }
  } catch (e) {
    console.error(e)
    ElMessage.error('导出发生错误: ' + (e.message || '未知错误'))
  } finally {
    loading.value = false
  }
}
</script>
