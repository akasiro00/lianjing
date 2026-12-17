<template>
  <el-dialog
    v-model="visible"
    title="请选择案件"
    width="680px"
    :close-on-click-modal="false"
    @close="handleClose"
  >
    <div class="case-selector-dialog-list">
      <div
        v-for="caseItem in cases"
        :key="caseItem.id"
        class="case-selector-dialog-card"
        :class="{
          selected: selectedCaseId === caseItem.id,
          initial: isInitial(caseItem.id),
          disabled: isDisabled(caseItem)
        }"
        @click="selectCase(caseItem)"
      >
        <div class="case-selector-dialog-header">
          <div class="case-selector-dialog-title">
            <h3>{{ caseItem.case_name }}</h3>
          </div>
          <div class="case-selector-dialog-tags">
            <el-tag v-if="caseItem.case_status" type="info" size="small" effect="plain">
              {{ caseItem.case_status }}
            </el-tag>
            <el-tag
              v-if="caseItem.closed_status === 1"
              type="danger"
              size="small"
              effect="dark"
            >
              已结案
            </el-tag>
            <el-tag
              v-else
              type="success"
              size="small"
              effect="light"
            >
              进行中
            </el-tag>
          </div>
        </div>
        <div class="case-selector-dialog-info">
          <span class="case-selector-dialog-info-item">
            <span class="case-selector-dialog-info-label">编号:</span>
            {{ caseItem.case_number }}
          </span>
          <span class="case-selector-dialog-info-item">
            <span class="case-selector-dialog-info-label">立案:</span>
            {{ formatDate(caseItem.case_start_time || caseItem.created_time) }}
          </span>
        </div>
      </div>
    </div>

    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button
        type="primary"
        :disabled="!selectedCaseId || isDisabled(selectedCase)"
        @click="handleConfirm"
      >
        确定
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false
  },
  cases: {
    type: Array,
    default: () => []
  },
  initialCaseId: {
    type: [String, Number],
    default: null
  },
  disableClosed: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:modelValue', 'confirm', 'cancel'])

const visible = ref(props.modelValue)
const selectedCaseId = ref(props.initialCaseId)

const selectedCase = computed(() => {
  return props.cases.find(caseItem => caseItem.id === selectedCaseId.value)
})

watch(() => props.modelValue, (value) => {
  visible.value = value
  if (value && props.initialCaseId) {
    selectedCaseId.value = props.initialCaseId
  }
})

watch(visible, (value) => {
  emit('update:modelValue', value)
})

const isInitial = (caseId) => {
  return caseId === props.initialCaseId
}

const isDisabled = (caseItem) => {
  if (!caseItem) return false
  if (!props.disableClosed) return false
  return caseItem.closed_status === 1
}

const selectCase = (caseItem) => {
  if (isDisabled(caseItem)) return
  selectedCaseId.value = caseItem.id
}

const handleConfirm = () => {
  if (!selectedCaseId.value) return
  const selected = props.cases.find(caseItem => caseItem.id === selectedCaseId.value)
  if (isDisabled(selected)) return

  emit('confirm', selected)
  visible.value = false
}

const handleClose = () => {
  emit('cancel')
  visible.value = false
}

const formatDate = (dateStr) => {
  if (!dateStr) return '-'
  const date = new Date(dateStr)
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`
}
</script>
